import { describe, expect, it } from 'vitest';
import {
  createSession as createCurrentSession,
  reportAction,
  participantReport,
  transition,
  validateCommand,
  type Context,
  type Report,
  type Session,
} from './connection.domain.js';
import { DEFAULT_CONNECTION_POLICIES } from './connection-policy.js';
import { project } from './connections.service.js';
// Historical fixtures intentionally retain the legacy delivery lifecycle.
function createSession(...args:Parameters<typeof createCurrentSession>){const s=createCurrentSession(...args);delete s.details.workflow;return s;}
const customer = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  owner = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  courier = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  other = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const serviceId = '11111111-1111-4111-8111-111111111111';
const now = '2026-10-29T09:00:00.000Z';
const ctx = (id = customer): Context => ({
  actor: { id, admin: false },
  now,
  service: { id: serviceId, ownerId: owner, eligible: true },
});
function preorder() {
  return createSession(
    {
      type: 'createPreorder',
      serviceId,
      items: [{ name: 'Bánh Flan', quantity: 2 }],
      readyAt: '2026-10-29T09:30:00Z',
    },
    ctx(),
  );
}
function collection() {
  return createSession(
    {
      type: 'createCollection',
      summary: 'Lấy 2 bánh flan',
      pickup: { lat: 10.12345, lng: 105.12345 },
      dropoff: { lat: 10.15678, lng: 105.15678 },
      terms: 'Lấy bánh, tiền ứng 30k, phí 20k',
    },
    { ...ctx(), service: undefined },
  );
}
function command(s: Session, type: string, more: Record<string, unknown> = {}) {
  return { type, sessionId: s.id, expectedVersion: s.version, ...more };
}
const report = (): Report => ({
  id: serviceId,
  sessionId: serviceId,
  reporterId: customer,
  subjectId: owner,
  status: 'OPEN',
  version: 1,
  statement: 'Đã nhận làm nhưng không làm',
  evidence: ['Trao đổi riêng'],
  createdAt: now,
  history: [],
});
describe('lightweight preorder', () => {
  it('allows acceptance only before the five-minute deadline, including older pending orders', () => {
    const s = preorder();
    const deadline = '2026-10-29T09:05:00.000Z';
    expect(s.expiresAt).toBe(deadline);
    const accepted = transition(s, command(s, 'accept'), {
      ...ctx(owner), now: '2026-10-29T09:04:59.999Z',
    });
    expect(transition(accepted, command(accepted, 'ready'), { ...ctx(owner), now: deadline }).status).toBe('READY');
    for (const pending of [s, { ...s, expiresAt: undefined }]) {
      expect(() => transition(pending, command(pending, 'accept'), { ...ctx(owner), now: deadline }))
        .toThrow('Yêu cầu đã hết hạn phản hồi');
    }
  });
  it('lets only the customer confirm pickup after the food is ready', () => {
    const s = preorder();
    const accepted = transition(s, command(s, 'accept'), ctx(owner));
    const ready = transition(accepted, command(accepted, 'ready'), ctx(owner));
    expect(ready.status).toBe('READY');
    expect(ready.details).toEqual({
      items: [{ name: 'Bánh Flan', quantity: 2 }],
      readyAt: '2026-10-29T09:30:00.000Z',
      readyMarkedAt: now,
      confirmBy: '2026-11-01T09:00:00.000Z',
    });
    expect(s.status).toBe('PENDING');
    expect(() => transition(s, command(s, 'confirmReceived'), ctx())).toThrow();
    expect(() => transition(ready, command(ready, 'confirmReceived'), ctx(owner))).toThrow();
    const received = transition(ready, command(ready, 'confirmReceived'), ctx());
    expect(received.details.receivedAt).toBe(now);
    expect(received.details.completionMethod).toBe('CUSTOMER');
    expect(() => transition(received, command(received, 'confirmReceived'), ctx())).toThrow();
  });
  it('does not let customer accept or unrelated person mark ready', () => {
    const s = preorder();
    expect(() => transition(s, command(s, 'accept'), ctx())).toThrow();
    const accepted = transition(s, command(s, 'accept'), ctx(owner));
    expect(() =>
      transition(accepted, command(accepted, 'ready'), ctx(other)),
    ).toThrow();
  });
  it('checks service eligibility again at accept', () => {
    const s = preorder();
    expect(() =>
      transition(s, command(s, 'accept'), {
        ...ctx(owner),
        service: { id: serviceId, ownerId: owner, eligible: false },
      }),
    ).toThrow();
  });
  it('rejects self requests, malformed quantity, past time and stale updates', () => {
    expect(() =>
      createSession(
        {
          type: 'createPreorder',
          serviceId,
          items: [{ name: 'X', quantity: 2 }],
          readyAt: '2026-10-29T09:30:00Z',
        },
        ctx(owner),
      ),
    ).toThrow();
    expect(() =>
      createSession(
        {
          type: 'createPreorder',
          serviceId,
          items: [{ name: 'X', quantity: 0 }],
          readyAt: now,
        },
        ctx(),
      ),
    ).toThrow();
    const s = preorder();
    expect(() =>
      transition(
        s,
        { ...command(s, 'accept'), expectedVersion: 0 },
        ctx(owner),
      ),
    ).toThrow('Phiên đã thay đổi');
  });
  it('rejects injected payment/GPS fields at command boundary', () => {
    expect(() =>
      validateCommand({
        type: 'createPreorder',
        serviceId,
        items: [],
        readyAt: now,
        customerLocation: { lat: 1, lng: 1 },
      }),
    ).toThrow();
    expect(() => validateCommand({ type: 'constructor' })).toThrow();
    expect(() =>
      validateCommand({
        type: 'accept',
        sessionId: serviceId,
        expectedVersion: 1,
        paid: true,
      }),
    ).toThrow();
  });
});
describe('independent collection connection', () => {
  it('selects exactly one offer with immutable accepted terms and revalidated eligibility', () => {
    const s = collection();
    const c = {
      ...ctx(courier),
      service: { id: serviceId, ownerId: courier, eligible: true },
    };
    const offered = transition(
      s,
      command(s, 'offer', { serviceId, terms: 'Ứng 30k, phí 20k' }),
      c,
    );
    const second = transition(
      offered,
      command(offered, 'offer', { serviceId: other, terms: 'Phí 25k' }),
      { ...ctx(other), service: { id: other, ownerId: other, eligible: true } },
    );
    const selected = transition(
      second,
      command(second, 'selectOffer', { offerId: second.offers[0]!.id }),
      { ...ctx(), service: c.service },
    );
    expect(selected.acceptedTerms).toBe('Ứng 30k, phí 20k');
    expect(selected.providerId).toBe(courier);
    expect(selected.offers[1]!.status).toBe('INVALIDATED');
    expect(() =>
      transition(
        selected,
        command(second, 'selectOffer', { offerId: second.offers[1]!.id }),
        ctx(),
      ),
    ).toThrow();
    expect(() =>
      transition(
        second,
        command(second, 'selectOffer', { offerId: second.offers[0]!.id }),
        { ...ctx(), service: { ...c.service, eligible: false } },
      ),
    ).toThrow();
  });
  it('requires distinct pickup and delivery lifecycle without changing preorder', () => {
    const s = createSession(
      {
        type: 'createCollection',
        summary: 'Lấy 2 bánh flan',
        serviceId,
        pickup: { lat: 10, lng: 105 },
        dropoff: { lat: 11, lng: 105 },
        terms: 'Đã thống nhất',
      },
      ctx(),
    );
    const accepted = transition(s, command(s, 'accept'), ctx(owner));
    expect(() =>
      transition(accepted, command(accepted, 'delivered'), ctx(owner)),
    ).toThrow();
    const picked = transition(
      accepted,
      command(accepted, 'pickedUp'),
      ctx(owner),
    );
    const delivered = transition(
      picked,
      command(picked, 'delivered'),
      ctx(owner),
    );
    expect(delivered.status).toBe('DELIVERED');
    expect(
      transition(delivered, command(delivered, 'confirmReceived'), ctx())
        .status,
    ).toBe('COMPLETED');
  });
  it('keeps post-pickup cancellation as unresolved rather than erasing custody', () => {
    const s = createSession(
      {
        type: 'createCollection',
        summary: 'Lấy 2 bánh flan',
        serviceId,
        pickup: { lat: 10, lng: 105 },
        dropoff: { lat: 11, lng: 105 },
        terms: 'Tự thỏa thuận',
      },
      ctx(),
    );
    const accepted = transition(s, command(s, 'accept'), ctx(owner)),
      picked = transition(accepted, command(accepted, 'pickedUp'), ctx(owner));
    expect(
      transition(
        picked,
        command(picked, 'cancel', { reason: 'Không liên hệ được' }),
        ctx(owner),
      ).status,
    ).toBe('NEEDS_RESOLUTION');
  });
  it('redacts exact endpoints, identity, text and competing offers before selection', () => {
    const s = collection();
    s.offers = [
      {
        id: other,
        serviceId,
        providerId: courier,
        status: 'PENDING',
        terms: 'Private offer',
      },
    ];
    const publicView = project(s, other);
    expect(publicView).not.toHaveProperty('customerId');
    expect(publicView.details).toEqual({
      summary: 'Lấy 2 bánh flan',
      pickupArea: { lat: 10.12, lng: 105.12 },
      dropoffArea: { lat: 10.16, lng: 105.16 },
    });
    expect(publicView.offers).toEqual([]);
  });
  it('prevents customers offering to themselves and outsiders cancelling', () => {
    const s = collection();
    expect(() =>
      transition(s, command(s, 'offer', { serviceId, terms: 'X' }), {
        ...ctx(),
        service: { id: serviceId, ownerId: customer, eligible: true },
      }),
    ).toThrow();
    expect(() => transition(s, command(s, 'cancel'), ctx(other))).toThrow();
  });
});
describe('report response, reasoned decision and appeal', () => {
  it('leaves reporting separate from violations and sanctions', () => {
    const r = report();
    const response = { type: 'respond', expectedVersion: 1, statement: 'Tôi có làm bánh' };
    expect(() => reportAction(r, response, ctx(owner))).toThrow();
    const decision = reportAction(r, {
      type: 'decide', expectedVersion: 1, statement: 'Chưa đủ căn cứ', outcome: 'INSUFFICIENT_EVIDENCE',
    }, { ...ctx(other), actor: { id: other, admin: true } });
    expect(() => reportAction(decision, { ...response, expectedVersion: 2 }, ctx())).toThrow();
    const responded = reportAction(decision, { ...response, expectedVersion: 2 }, ctx(owner));
    expect(responded).not.toHaveProperty('restriction');
    expect(() => reportAction(responded, { ...response, expectedVersion: 3 }, ctx(owner))).toThrow();
    const appealed = reportAction(responded, {
      type: 'appeal', expectedVersion: 3, statement: 'Bổ sung ảnh',
    }, ctx(owner));
    expect(participantReport(appealed, customer)).toMatchObject({
      status: 'DECIDED', version: undefined, statement: r.statement,
      history: [expect.objectContaining({ type: 'decide' })],
    });
    expect(participantReport(appealed, owner)).toMatchObject({
      status: 'APPEALED', statement: '', evidence: [],
      history: [expect.objectContaining({ type: 'decide' }), expect.objectContaining({ type: 'respond' }), expect.objectContaining({ type: 'appeal' })],
    });
  });
  it('does not accept forged admin decisions or interested admin decisions', () => {
    expect(() =>
      reportAction(
        report(),
        {
          type: 'decide',
          expectedVersion: 1,
          statement: 'Phạt',
          outcome: 'SUBSTANTIATED',
        },
        ctx(),
      ),
    ).toThrow();
    expect(() =>
      reportAction(
        report(),
        {
          type: 'decide',
          expectedVersion: 1,
          statement: 'Phạt',
          outcome: 'SUBSTANTIATED',
        },
        { ...ctx(owner), actor: { id: owner, admin: true } },
      ),
    ).toThrow();
  });
  it('requires reason, version, suitable state and report party', () => {
    expect(() =>
      reportAction(
        report(),
        { type: 'respond', expectedVersion: 1, statement: 'X' },
        ctx(other),
      ),
    ).toThrow();
    expect(() =>
      reportAction(
        report(),
        { type: 'appeal', expectedVersion: 1, statement: 'X' },
        ctx(),
      ),
    ).toThrow();
    expect(() =>
      reportAction(
        report(),
        { type: 'respond', expectedVersion: 1, statement: '' },
        ctx(),
      ),
    ).toThrow();
    expect(() =>
      reportAction(
        report(),
        { type: 'respond', expectedVersion: 2, statement: 'X' },
        ctx(),
      ),
    ).toThrow();
    expect(() =>
      reportAction(
        report(),
        {
          type: 'respond',
          expectedVersion: 1,
          statement: 'X',
          outcome: 'SUBSTANTIATED',
        },
        ctx(),
      ),
    ).toThrow();
    expect(() =>
      reportAction(
        report(),
        {
          type: 'decide',
          expectedVersion: 1,
          statement: 'Chưa đủ căn cứ',
          outcome: 'UNSUBSTANTIATED',
          sanction: 'Khóa tài khoản',
        },
        { ...ctx(other), actor: { id: other, admin: true } },
      ),
    ).toThrow(/Chỉ ghi biện pháp khi báo cáo có căn cứ/);
  });

  it('allows unlock/restore measure when reviewAppeal accepts an appeal, while allowing restore-free insufficient decisions', () => {
    const adminCtx = { ...ctx(other), actor: { id: other, admin: true } };
    const decided = reportAction(
      report(),
      {
        type: 'decide',
        expectedVersion: 1,
        statement: 'Vi phạm ứng xử ban đầu',
        outcome: 'SUBSTANTIATED',
        sanction: 'Tạm khóa tài khoản',
      },
      adminCtx,
    );
    const appealed = reportAction(
      decided,
      { type: 'appeal', expectedVersion: 2, statement: 'Đã cung cấp bằng chứng mới' },
      ctx(owner),
    );
    const unlocked = reportAction(
      appealed,
      {
        type: 'reviewAppeal',
        expectedVersion: 3,
        statement: 'Xác minh lại không có vi phạm',
        outcome: 'UNSUBSTANTIATED',
        sanction: 'Mở khóa tài khoản',
      },
      adminCtx,
    );
    expect(unlocked.status).toBe('CLOSED');
    expect(unlocked.history.at(-1)).toMatchObject({
      type: 'reviewAppeal',
      outcome: 'UNSUBSTANTIATED',
      sanction: 'Mở khóa tài khoản',
    });

    const clearedWithoutMeasure = reportAction(
      appealed,
      {
        type: 'reviewAppeal',
        expectedVersion: 3,
        statement: 'Chưa đủ bằng chứng kết luận vi phạm',
        outcome: 'INSUFFICIENT_EVIDENCE',
      },
      adminCtx,
    );
    expect(clearedWithoutMeasure.status).toBe('CLOSED');
    expect(clearedWithoutMeasure.history.at(-1)).toMatchObject({
      type: 'reviewAppeal',
      outcome: 'INSUFFICIENT_EVIDENCE',
    });
  });
});

describe('private participant exchange', () => {
  it('rejects messages after READY and preserves the closed state',()=>{
    const s=preorder(),accepted=transition(s,command(s,'accept'),ctx(owner)),ready=transition(accepted,command(accepted,'ready'),ctx(owner));
    expect(()=>transition(ready,command(ready,'message',{text:'Late'}),ctx())).toThrow();expect(ready.status).toBe('READY');
  });
  it('rejects post-completion exchange without changing accepted terms',()=>{
    const s=collection();s.providerId=courier;s.serviceId=serviceId;s.status='COMPLETED';s.acceptedTerms='Ứng30k, phí20k';
    expect(()=>transition(s,command(s,'message',{text:'Late'}),ctx(courier))).toThrow();expect(s.acceptedTerms).toBe('Ứng30k, phí20k');
  });
  it('rejects unselected courier, empty/oversized text and injected term changes', () => {
    const s = collection();
    expect(() =>
      transition(s, command(s, 'message', { text: 'Spam' }), ctx(other)),
    ).toThrow();
    expect(() =>
      transition(s, command(s, 'message', { text: '  ' }), ctx()),
    ).toThrow();
    expect(() =>
      transition(s, command(s, 'message', { text: 'x'.repeat(2001) }), ctx()),
    ).toThrow();
    expect(() =>
      validateCommand(
        command(s, 'message', { text: 'X', acceptedTerms: 'Đổi tiền' }),
      ),
    ).toThrow();
  });
});

describe('withdrawing an unselected proposal', () => {
  it('withdraws only the caller offer and permits a later proposal', () => {
    const s = collection();
    const provider = {
      ...ctx(courier),
      service: { id: serviceId, ownerId: courier, eligible: true },
    };
    const offered = transition(
      s,
      command(s, 'offer', { serviceId, terms: 'Phí20k' }),
      provider,
    );
    const otherOffer = {
      id: other,
      serviceId: other,
      providerId: other,
      status: 'PENDING' as const,
      terms: 'Phí25k',
    };
    offered.offers.push(otherOffer);
    const withdrawn = transition(
      offered,
      command(offered, 'withdrawOffer', { offerId: offered.offers[0]!.id }),
      ctx(courier),
    );
    expect(withdrawn.status).toBe('PENDING');
    expect(withdrawn.offers[0]!.status).toBe('WITHDRAWN');
    expect(withdrawn.offers[1]).toEqual(otherOffer);
    expect(() =>
      transition(
        withdrawn,
        command(withdrawn, 'selectOffer', { offerId: withdrawn.offers[0]!.id }),
        { ...ctx(), service: provider.service },
      ),
    ).toThrow();
    expect(
      transition(
        withdrawn,
        command(withdrawn, 'offer', { serviceId, terms: 'Đề nghị mới' }),
        provider,
      ).offers,
    ).toHaveLength(3);
  });
  it('rejects nonauthors and withdrawing after selection', () => {
    const s = collection(),
      provider = {
        ...ctx(courier),
        service: { id: serviceId, ownerId: courier, eligible: true },
      };
    const offered = transition(
      s,
      command(s, 'offer', { serviceId, terms: 'Phí20k' }),
      provider,
    );
    expect(() =>
      transition(
        offered,
        command(offered, 'withdrawOffer', { offerId: offered.offers[0]!.id }),
        ctx(other),
      ),
    ).toThrow();
    const chosen = transition(
      offered,
      command(offered, 'selectOffer', { offerId: offered.offers[0]!.id }),
      { ...ctx(), service: provider.service },
    );
    expect(() =>
      transition(
        chosen,
        command(chosen, 'withdrawOffer', { offerId: chosen.offers[0]!.id }),
        ctx(courier),
      ),
    ).toThrow();
  });
});

describe('collection response deadline',()=>{
 it('sets a server-owned sixty-second deadline and rejects acceptance or offers at its boundary',()=>{
  const c=createSession({type:'createCollection',serviceId,pickup:{lat:10,lng:105},dropoff:{lat:11,lng:106},summary:'Hàng',terms:'Thỏa thuận'},ctx());
  expect(c.expiresAt).toBe('2026-10-29T09:01:00.000Z');
  expect(()=>transition(c,{type:'accept',sessionId:c.id,expectedVersion:c.version},{...ctx(owner),now:c.expiresAt!})).toThrow('hết hạn');
  const accepted=transition(c,{type:'accept',sessionId:c.id,expectedVersion:c.version},{...ctx(owner),now:'2026-10-29T09:00:59.999Z'});
  expect(transition(accepted,{type:'pickedUp',sessionId:c.id,expectedVersion:accepted.version},{...ctx(owner),now:'2026-10-29T09:02:00.000Z'}).status).toBe('PICKED_UP');
 });
 it('uses the selected public duration and rejects offers and selection at expiry',()=>{
  const context={...ctx(),service:undefined};
  const draft={type:'createCollection',pickup:{lat:10,lng:105},dropoff:{lat:11,lng:106},summary:'Hàng',terms:'Ghi chú'};
  expect(createSession(draft,context).expiresAt).toBe('2026-10-29T09:05:00.000Z');
  expect(createSession({...draft,durationSeconds:900},context).expiresAt).toBe('2026-10-29T09:15:00.000Z');
  expect(()=>createSession({...draft,durationSeconds:60},context)).toThrow('Hãy chọn lại thời hạn');
  expect(()=>createSession({...draft,serviceId,durationSeconds:600},ctx())).toThrow('chỉ áp dụng');
  const publicRequest=createSession(validateCommand({...draft,durationSeconds:600}),context);
  expect(publicRequest.expiresAt).toBe('2026-10-29T09:10:00.000Z');
  const offer={type:'offer',sessionId:publicRequest.id,expectedVersion:1,serviceId,terms:'Tới lấy ngay'};
  const offered=transition(publicRequest,offer,{...ctx(owner),now:'2026-10-29T09:09:00.000Z'});
  expect(offered.offers).toHaveLength(1);
  expect(()=>transition(publicRequest,offer,{...ctx(owner),now:publicRequest.expiresAt!})).toThrow('hết thời hạn');
  expect(()=>transition(offered,{type:'selectOffer',expectedVersion:offered.version,offerId:offered.offers[0]!.id},{...ctx(),now:publicRequest.expiresAt!})).toThrow('hết thời hạn');
 });
 it('lets an authorized provider preview coarse routing area without disclosing exact address, private terms, identity or competitors',()=>{
  const s=createSession({type:'createCollection',pickup:{lat:10.0345,lng:105.7745},dropoff:{lat:11.0445,lng:106.1245},pickupAddress:'Điểm lấy chính xác',dropoffAddress:'Điểm giao chính xác',summary:'Hàng',terms:'Gọi 0909123456'}, {...ctx(),service:undefined});
  const preview=project(s,courier,false,true) as any;
  expect(preview.details.pickup).toEqual({lat:10.03,lng:105.77});
  expect(preview.details.pickupAddress).toBeUndefined();
  expect(preview.details.dropoffAddress).toBeUndefined();
  expect(preview.details.terms).toBeUndefined();
  expect(preview.customerId).toBeUndefined();
  expect((project(s,other) as any).details.pickup).toBeUndefined();
 });
})

it('records configured food and delivery deadlines independently and preserves deadlines already set', () => {
  const policies = {
    order_food: { responseSeconds: 420, confirmHours: 12 },
    delivery: { ...DEFAULT_CONNECTION_POLICIES.delivery, directSeconds: 90, publicShortMinutes: 8, confirmHours: 24 },
  };
  const food = createSession({ type: 'createPreorder', serviceId,
    items: [{name:'Bánh', quantity:1}], readyAt:'2026-10-29T09:30:00Z' }, { ...ctx(), policies });
  expect(food.expiresAt).toBe('2026-10-29T09:07:00.000Z');
  const acceptedFood = transition(food, command(food,'accept'), { ...ctx(owner), now:'2026-10-29T09:06:00Z' });
  expect(acceptedFood.status).toBe('ACCEPTED');
  const readyFood = transition(acceptedFood, command(acceptedFood, 'ready'), { ...ctx(owner), now:'2026-10-29T09:20:00Z', policies });
  expect(readyFood.status).toBe('READY');
  expect(readyFood.details.readyMarkedAt).toBe('2026-10-29T09:20:00Z');
  expect(readyFood.details.confirmBy).toBe('2026-10-29T21:20:00.000Z');
  const draft = { type:'createCollection', summary:'Bánh', terms:'Giao hộ',
    pickup:{lat:10,lng:105}, dropoff:{lat:10.1,lng:105.1} };
  expect(createSession(draft, { ...ctx(), service:undefined, policies }).expiresAt).toBe('2026-10-29T09:08:00.000Z');
  const direct = createSession({ ...draft, serviceId }, { ...ctx(), policies });
  expect(direct.expiresAt).toBe('2026-10-29T09:01:30.000Z');
  const accepted = transition(direct, command(direct,'accept'), ctx(owner));
  const picked = transition(accepted, command(accepted,'pickedUp'), ctx(owner));
  const delivered = transition(picked, command(picked,'delivered'), { ...ctx(owner), policies });
  expect(delivered.details.confirmBy).toBe('2026-10-30T09:00:00.000Z');
});

describe('cancellation and rejection history metadata', () => {
  it('records default reason and actor for pre-connection cancel and explicit actor/stage for post-connection cancel and reject', () => {
    const pendingOrder = createSession(
      {
        type: 'createPreorder',
        serviceId,
        items: [{ name: 'Bánh mì', quantity: 1 }],
        readyAt: '2026-10-29T09:30:00Z',
      },
      ctx(),
    );
    const cancelledBefore = transition(
      pendingOrder,
      command(pendingOrder, 'cancel'),
      ctx(),
    );
    expect(cancelledBefore.status).toBe('CANCELLED');
    expect(cancelledBefore.cancellationReason).toBe(
      'Khách hàng chủ động hủy yêu cầu (không còn nhu cầu)',
    );
    expect(cancelledBefore.details.cancelledBy).toBe(ctx().actor.id);
    expect(cancelledBefore.details.cancelledAfterConnection).toBe(false);

    const orderForAfter = createSession(
      {
        type: 'createPreorder',
        serviceId,
        items: [{ name: 'Cà phê', quantity: 1 }],
        readyAt: '2026-10-29T09:30:00Z',
      },
      ctx(),
    );
    const acceptedOrder = transition(
      orderForAfter,
      command(orderForAfter, 'accept'),
      ctx(owner),
    );
    const cancelledAfter = transition(
      acceptedOrder,
      command(acceptedOrder, 'cancel', { reason: 'Quán hết nguyên liệu' }),
      ctx(owner),
    );
    expect(cancelledAfter.cancellationReason).toBe('Quán hết nguyên liệu');
    expect(cancelledAfter.details.cancelledBy).toBe(ctx(owner).actor.id);
    expect(cancelledAfter.details.cancelledAfterConnection).toBe(true);

    const freshOrder = createSession(
      {
        type: 'createPreorder',
        serviceId,
        items: [{ name: 'Trà đá', quantity: 1 }],
        readyAt: '2026-10-29T09:30:00Z',
      },
      ctx(),
    );
    const rejected = transition(
      freshOrder,
      command(freshOrder, 'reject', { reason: 'Quán tạm nghỉ trưa' }),
      ctx(owner),
    );
    expect(rejected.status).toBe('REJECTED');
    expect(rejected.cancellationReason).toBe('Quán tạm nghỉ trưa');
    expect(rejected.details.rejectedBy).toBe(ctx(owner).actor.id);
    expect(rejected.details.rejectionReason).toBe('Quán tạm nghỉ trưa');
  });
});
