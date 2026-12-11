import { describe, expect, it, vi } from 'vitest';
import { ConnectionsService } from './connections.service.js';
import type { Report, Session } from './connection.domain.js';

const CUSTOMER = '10000000-0000-4000-8000-000000000001';
const PROVIDER = '10000000-0000-4000-8000-000000000002';
const OTHER = '10000000-0000-4000-8000-000000000003';
const SERVICE = '10000000-0000-4000-8000-000000000004';
const SESSION = '10000000-0000-4000-8000-000000000005';
const REPORT = '10000000-0000-4000-8000-000000000006';
const NOW = '2026-10-29T10:00:00.000Z';

function fixture(): Session {
  return {
    id: SESSION,
    kind: 'COLLECTION',
    customerId: CUSTOMER,
    serviceId: null,
    providerId: null,
    status: 'PENDING',
    version: 1,
    createdAt: NOW,
    updatedAt: NOW,
    details: {
      pickup: { lat: 10.012345, lng: 105.012345 },
      dropoff: { lat: 10.076543, lng: 105.076543 },
      terms: 'PRIVATE address and advance',
      linkedPreorderId: 'private-reference',
    },
    offers: [
      {
        id: 'other-offer',
        serviceId: 'other-service',
        providerId: OTHER,
        terms: 'PRIVATE competitor quote',
        status: 'PENDING',
      },
    ],
  };
}

function harness(
  options: {
    admin?: boolean;
    ready?: boolean;
    active?: boolean;
    session?: Session;
    events?: unknown[];
    report?: Report;
  } = {},
) {
  let session = structuredClone(options.session ?? fixture());
  const commands = new Map<string, { payload: unknown; result: unknown }>();
  const query = vi.fn(async (sql: string, args: any[] = []): Promise<any[]> => {
    if (sql.startsWith('SET LOCAL') || sql.startsWith('SELECT pg_advisory'))
      return [];
    if (sql.includes("to_regclass('connection_workflows.sessions')"))
      return [{ ready: options.ready !== false }];
    if (sql.includes('FOR UPDATE SKIP LOCKED')) return [];
    if (sql.includes('AS busy')) return [{busy:false}];
    if (sql.startsWith('SELECT data FROM booking.policy')) return [{data:{}}];
    if (sql.startsWith('SELECT clock_timestamp')) return [{ now: NOW }];
    if (sql.startsWith('SELECT id,role FROM users'))
      return options.active === false ? [] : [{ id: args[0], role: options.admin ? 'ADMIN' : 'USER' }];
    if (
      sql.startsWith('SELECT payload,result FROM connection_workflows.commands')
    ) {
      const stored = commands.get(args[0] + ':' + args[1]);
      return stored ? [stored] : [];
    }
    if (sql.startsWith('INSERT INTO connection_workflows.commands')) {
      commands.set(args[0] + ':' + args[1], {
        payload: JSON.parse(args[2]),
        result: JSON.parse(args[3]),
      });
      return [];
    }
    if (sql.startsWith('SELECT data FROM connection_workflows.sessions'))
      return [{ data: structuredClone(session) }];
    if (sql.startsWith('SELECT EXISTS(SELECT 1 FROM services s')) return [{allowed:true}];
    if (sql.includes('ST_Y(COALESCE(sp.live_location'))
      return [{ id: SERVICE, lat: 10, lng: 105 }];
    if (sql.startsWith('SELECT s.id,s.owner_id'))
      return [{ id: SERVICE, ownerId: PROVIDER, eligible: true }];
    if (sql.startsWith('UPDATE connection_workflows.sessions')) {
      session = JSON.parse(args[5]);
      return [];
    }
    if (sql.startsWith('INSERT INTO connection_workflows.events')) return [];
    if (
      sql.startsWith('INSERT INTO connection_workflows.positions') ||
      sql.startsWith('DELETE FROM connection_workflows.positions')
    )
      return [];
    if (sql.startsWith('SELECT actor_id AS'))
      return [{ actorId: PROVIDER, lat: 10, lng: 105, updatedAt: NOW }];
    if (
      sql.startsWith('SELECT version,actor_id') ||
      sql.startsWith('SELECT e.version,e.actor_id')
    )
      return options.events ?? [];
    if(sql.startsWith('SELECT session_id,count'))return [{session_id:SESSION,incoming:2}];
    if(sql.startsWith('SELECT data FROM connection_workflows.reports WHERE reporter_id'))return [];
    if (
      sql.startsWith('SELECT data FROM connection_workflows.reports WHERE id=')
    )
      return options.report ? [{ data: structuredClone(options.report) }] : [];
    throw new Error('Unexpected SQL in boundary test: ' + sql.slice(0, 100));
  });
  const transaction = vi.fn(async (action: (m: any) => unknown) =>
    action({ query }),
  );
  return {
    service: new ConnectionsService({ transaction } as any,{acceptingIds:async()=>[SERVICE]} as any),
    query,
    session: () => session,
    commands,
  };
}

describe('Connections service independent security boundaries', () => {
  it('does not leak private endpoints, identity or competing quotes in public offer response or replay', async () => {
    const { service, query } = harness();
    const command = {
      type: 'offer',
      sessionId: SESSION,
      expectedVersion: 1,
      serviceId: SERVICE,
      terms: 'My delivery conditions',
    };
    const result: any = await service.command(
      PROVIDER,
      'offer-key-001',
      command,
    );
    expect(result.customerId).toBeUndefined();
    expect(result.details).not.toHaveProperty('pickup');
    expect(result.details).not.toHaveProperty('dropoff');
    expect(result.details).not.toHaveProperty('terms');
    expect(result.details).not.toHaveProperty('linkedPreorderId');
    expect(result.details.pickupArea).toEqual({ lat: 10.01, lng: 105.01 });
    expect(result.offers).toHaveLength(1);
    expect(result.offers[0].providerId).toBe(PROVIDER);
    expect(JSON.stringify(result)).not.toContain('PRIVATE');
    const replay = await service.command(PROVIDER, 'offer-key-001', command);
    expect(replay).toEqual(result);
    expect(
      query.mock.calls.filter(([sql]) =>
        sql.startsWith('UPDATE connection_workflows.sessions'),
      ),
    ).toHaveLength(1);
  });

  it('rejects reuse of an idempotency key for changed terms without another mutation', async () => {
    const { service, query } = harness();
    const command = {
      type: 'offer',
      sessionId: SESSION,
      expectedVersion: 1,
      serviceId: SERVICE,
      terms: 'Original fee',
    };
    await service.command(PROVIDER, 'offer-key-002', command);
    await expect(
      service.command(PROVIDER, 'offer-key-002', {
        ...command,
        terms: 'Changed fee',
      }),
    ).rejects.toMatchObject({ status: 409 });
    expect(
      query.mock.calls.filter(([sql]) =>
        sql.startsWith('UPDATE connection_workflows.sessions'),
      ),
    ).toHaveLength(1);
  });

  it('does not let an outsider read a private session', async () => {
    const session = fixture();
    session.serviceId = SERVICE;
    session.providerId = PROVIDER;
    session.offers = [];
    const { service, query } = harness({ session });
    await expect(service.detail(OTHER, SESSION)).rejects.toMatchObject({
      status: 403,
    });
    expect(
      query.mock.calls.some(([sql]) =>
        sql.startsWith('SELECT version,actor_id'),
      ),
    ).toBe(false);
  });

  it('hides competing quote events from the selected provider', async () => {
    const session = fixture();
    session.serviceId = SERVICE;
    session.providerId = PROVIDER;
    session.status = 'ACCEPTED';
    session.offers.push({
      id: 'selected',
      serviceId: SERVICE,
      providerId: PROVIDER,
      terms: 'Mine',
      status: 'SELECTED',
    });
    const events = [
      {
        type: 'offer',
        actorId: OTHER,
        data: { terms: 'PRIVATE competing fee' },
      },
      {
        type: 'withdrawOffer',
        actorId: OTHER,
        data: { offerId: 'PRIVATE competitor withdrawn' },
      },
      { type: 'offer', actorId: PROVIDER, data: { terms: 'Mine' } },
      { type: 'selectOffer', actorId: CUSTOMER, data: { offerId: 'selected' } },
    ];
    const { service } = harness({ session, events });
    const result: any = await service.detail(PROVIDER, SESSION);
    expect(result.events).toHaveLength(2);
    expect(JSON.stringify(result)).not.toContain('PRIVATE competitor');
    expect(JSON.stringify(result)).not.toContain('PRIVATE competing');
  });

  it('does not expose administrative reports to an ordinary authenticated user', async () => {
    const { service } = harness();
    await expect(service.reports(CUSTOMER, true)).rejects.toMatchObject({
      status: 403,
    });
  });

  it('rejects reports naming an unrelated user instead of the session counterparty', async () => {
    const session = fixture();
    session.serviceId = SERVICE;
    session.providerId = PROVIDER;
    const { service } = harness({ session });
    await expect(
      service.report(CUSTOMER, 'report-key-001', {
        sessionId: SESSION,
        subjectId: OTHER,
        statement: 'Accusation',
      }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('does not allow outsiders to respond to a report', async () => {
    const report: Report = {
      id: REPORT,
      sessionId: SESSION,
      reporterId: CUSTOMER,
      subjectId: PROVIDER,
      status: 'OPEN',
      version: 1,
      statement: 'Complaint',
      evidence: [],
      createdAt: NOW,
      history: [],
    };
    const { service } = harness({ report });
    await expect(
      service.reportCommand(OTHER, 'report-key-002', REPORT, {
        type: 'respond',
        expectedVersion: 1,
        statement: 'Forged response',
      }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('requires an active account before reading even a known session', async () => {
    const { service, query } = harness({ active: false });
    await expect(service.detail(CUSTOMER, SESSION)).rejects.toMatchObject({
      status: 403,
    });
    expect(
      query.mock.calls.some(([sql]) =>
        sql.startsWith('SELECT data FROM connection_workflows.sessions WHERE id='),
      ),
    ).toBe(false);
  });

  it('fails with 503 when durable schema is unavailable rather than accepting a transient command', async () => {
    const { service, query } = harness({ ready: false });
    await expect(
      service.command(CUSTOMER, 'missing-schema-001', {
        type: 'createCollection',
      }),
    ).rejects.toMatchObject({ status: 503 });
    expect(
      query.mock.calls.some(([sql]) => sql.startsWith('INSERT INTO')),
    ).toBe(false);
  });

  it('never allows the customer to publish GPS through collection provider tracking', async () => {
    const session = fixture();
    session.serviceId = SERVICE;
    session.providerId = PROVIDER;
    session.status = 'ACCEPTED';
    const { service, query } = harness({ session });
    await expect(
      service.position(CUSTOMER, SESSION, { lat: 10, lng: 105 }),
    ).rejects.toMatchObject({ status: 403 });
    expect(
      query.mock.calls.some(([sql]) =>
        sql.startsWith('INSERT INTO connection_workflows.positions'),
      ),
    ).toBe(false);
  });

  it('does not let an unselected courier read the selected provider position', async () => {
    const session = fixture();
    session.serviceId = SERVICE;
    session.providerId = PROVIDER;
    session.status = 'ACCEPTED';
    const { service } = harness({ session });
    await expect(service.positions(OTHER, SESSION)).rejects.toMatchObject({
      status: 403,
    });
  });

  it('does not return positions after the collection connection ends', async () => {
    const session = fixture();
    session.serviceId = SERVICE;
    session.providerId = PROVIDER;
    session.status = 'COMPLETED';
    const { service, query } = harness({ session });
    expect(await service.positions(CUSTOMER, SESSION)).toEqual({
      positions: [],
    });
    expect(
      query.mock.calls.some(([sql]) => sql.startsWith('SELECT actor_id AS')),
    ).toBe(false);
    await expect(
      service.position(PROVIDER, SESSION, { lat: 10, lng: 105 }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('only stores a provider position after an explicit valid sharing call', async () => {
    const session = fixture();
    session.serviceId = SERVICE;
    session.providerId = PROVIDER;
    session.status = 'ACCEPTED';
    const { service, query } = harness({ session });
    expect(
      await service.position(PROVIDER, SESSION, { lat: 10, lng: 105 }),
    ).toEqual({ sharing: true, updatedAt: NOW });
    expect(
      query.mock.calls.filter(([sql]) =>
        sql.startsWith('INSERT INTO connection_workflows.positions'),
      ),
    ).toHaveLength(1);
    expect(await service.position(PROVIDER, SESSION, {}, true)).toEqual({
      sharing: false,
    });
    expect(
      query.mock.calls.some(([sql]) =>
        sql.startsWith('DELETE FROM connection_workflows.positions'),
      ),
    ).toBe(true);
  });

  it('does not allow preorder connections to become a customer or provider GPS channel', async () => {
    const session = fixture();
    session.kind = 'PREORDER';
    session.serviceId = SERVICE;
    session.providerId = PROVIDER;
    session.status = 'ACCEPTED';
    const { service } = harness({ session });
    expect(await service.positions(CUSTOMER, SESSION)).toEqual({
      positions: [],
    });
    await expect(
      service.position(PROVIDER, SESSION, { lat: 10, lng: 105 }),
    ).rejects.toMatchObject({ status: 403 });
  });
});

describe('private message persistence boundary', () => {
  it('stores one participant message event and replays without a duplicate', async () => {
    const session = fixture();
    session.serviceId = SERVICE;
    session.providerId = PROVIDER;
    session.status = 'ACCEPTED';
    session.acceptedTerms = 'Immutable agreement';
    const { service, query } = harness({ session });
    const command = {
      type: 'message',
      sessionId: SESSION,
      expectedVersion: 1,
      text: 'Private follow-up',
    };
    const first: any = await service.command(
      CUSTOMER,
      'message-key-001',
      command,
    );
    expect(first.status).toBe('ACCEPTED');
    expect(first.acceptedTerms).toBe('Immutable agreement');
    expect(first.version).toBe(2);
    const replay = await service.command(CUSTOMER, 'message-key-001', command);
    expect(replay).toEqual(first);
    expect(
      query.mock.calls.filter(([sql]) =>
        sql.startsWith('INSERT INTO connection_workflows.events'),
      ),
    ).toHaveLength(1);
    const event = query.mock.calls.find(([sql]) =>
      sql.startsWith('INSERT INTO connection_workflows.events'),
    )!;
    expect(event[1]![3]).toBe('message');
    expect(JSON.parse(event[1]![4]).text).toBe('Private follow-up');
    expect(
      query.mock.calls.some(([sql]) =>
        sql.startsWith('INSERT INTO connection_workflows.positions'),
      ),
    ).toBe(false);
  });
  it('does not persist an unselected courier message or return private message history', async () => {
    const { service, query } = harness({
      events: [
        { type: 'message', actorId: CUSTOMER, data: { text: 'Private' } },
      ],
    });
    await expect(
      service.command(OTHER, 'outsider-message-001', {
        type: 'message',
        sessionId: SESSION,
        expectedVersion: 1,
        text: 'Spam',
      }),
    ).rejects.toMatchObject({ status: 403 });
    expect(
      query.mock.calls.some(([sql]) =>
        sql.startsWith('INSERT INTO connection_workflows.events'),
      ),
    ).toBe(false);
    expect((await service.detail(OTHER, SESSION)).events).toEqual([]);
  });
});


describe('closed connection chat privacy',()=>{
 for(const actor of [CUSTOMER,PROVIDER])it(`withholds closed chat from participant ${actor}`,async()=>{
  const session={...fixture(),providerId:PROVIDER,serviceId:SERVICE,status:'COMPLETED' as const,details:{workflow:'CONNECTION_ONLY'}};
  const {service}=harness({session,events:[{type:'message',actorId:CUSTOMER,data:{text:'PRIVATE history'}},{type:'endConnection',actorId:PROVIDER,data:{reason:'Ended'}}]});
  const result=await service.detail(actor,SESSION);expect(result.events).toHaveLength(1);expect(JSON.stringify(result)).not.toContain('PRIVATE history');
  await expect(service.command(actor,'closed-message-193',{type:'message',sessionId:SESSION,expectedVersion:session.version,text:'Late message'})).rejects.toMatchObject({status:409});
 });
 it('retains historical messages for an authenticated Admin only',async()=>{
  const session={...fixture(),providerId:PROVIDER,serviceId:SERVICE,status:'COMPLETED' as const,details:{workflow:'CONNECTION_ONLY'}};
  const {service}=harness({admin:true,session,events:[{type:'message',actorId:CUSTOMER,data:{text:'PRIVATE history'}}]});
  expect(JSON.stringify(await service.detail(OTHER,SESSION))).toContain('PRIVATE history');
 });
});


it('returns incoming counts without message bodies only while the participant channel is active',async()=>{
 const active={...fixture(),providerId:PROVIDER,serviceId:SERVICE,status:'ACCEPTED' as const,details:{workflow:'CONNECTION_ONLY'}};
 const opened=harness({session:active});const result=await opened.service.mine(CUSTOMER);expect((result.sessions[0] as any).chat).toEqual({incomingCount:2});expect(JSON.stringify(result)).not.toContain('text');
 const closed=harness({session:{...active,status:'COMPLETED'}});expect((await closed.service.mine(CUSTOMER)).sessions[0]).not.toHaveProperty('chat');expect(closed.query.mock.calls.some(([sql])=>sql.startsWith('SELECT session_id,count'))).toBe(false);
});
