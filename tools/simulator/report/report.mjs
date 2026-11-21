import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import { deliveryEstimate } from '../../../apps/web/src/utils/delivery-estimate.ts';
import { decodePolyline, distance, metrics, pointAt } from '../control/engine.mjs';

const { io } = createRequire(new URL('../../../apps/web/package.json', import.meta.url))('socket.io-client');
const dropoff = { lat: 10.024970, lng: 105.775196 };
const web = (port, query = 'layers=services') => `http://127.0.0.1:${port}/?${query}`;

export function createReport({ api, accounts, actors, engine, ports, unavailable }) {
  const customer = accounts.find(a => a.kind === 'customer');
  const shipper = actors.find(a => a.label === 'Giao hộ 24h');
  const admin = accounts.find(a => a.kind === 'admin');
  const shop = actors.find(a => a.label === 'Tiệm trái cây tươi 68');
  const pickup = customer.position;
  const tokens = new Map(), sockets = new Set();
  const state = { phase: 'Chưa tạo kết nối', sessionId: null, updates: 0, checks: [], status: 'idle', error: '', estimate: null, mode: 'direct', preorder: { id: null, status: 'idle' } };
  let paths, offerId, leg = 0, meters = 0, timer, busy = false, closed = false;

  async function login(actor) {
    if (tokens.has(actor.id)) return tokens.get(actor.id);
    const r = await fetch(api + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: actor.email, password: actor.password }), signal: AbortSignal.timeout(6000) });
    if (!r.ok) throw Error(`Đăng nhập ${actor.label} gặp HTTP ${r.status}.`);
    const { accessToken } = await r.json();
    if (!accessToken) throw Error('API không trả phiên đăng nhập demo.');
    tokens.set(actor.id, accessToken);
    return accessToken;
  }

  async function request(actor, path, data, retried = false) {
    const token = actor ? await login(actor) : '';
    const r = await fetch(api + path, {
      method: data ? 'POST' : 'GET',
      headers: { ...(token && { Authorization: 'Bearer ' + token }), 'Content-Type': 'application/json', 'idempotency-key': randomUUID() },
      ...(data && { body: JSON.stringify(data) }), signal: AbortSignal.timeout(10000),
    });
    if (r.status === 401 && actor && !retried) {
      tokens.delete(actor.id);
      return request(actor, path, data, true);
    }
    return { status: r.status, data: await r.json().catch(() => null) };
  }

  async function command(actor, type, data, sessionId = state.sessionId) {
    const detail = type.startsWith('create') ? null : await request(actor, '/service-connections/' + sessionId);
    const version = detail?.data?.session?.version;
    if (detail && !Number.isInteger(version)) throw Error(`Chưa đọc được phiên cho bước ${type} (HTTP ${detail.status}).`);
    const response = await request(actor, '/service-connections/commands', {
      type, ...(version === undefined ? {} : { sessionId, expectedVersion: version }), ...data,
    });
    if (response.status >= 300) throw Error(`Bước ${type} gặp HTTP ${response.status}.`);
    return response.data;
  }

  const sessionPath = () => '/service-connections/' + state.sessionId;
  const message = text => command(shipper, 'message', { text });
  function check(name, pass, status) {
    const item = { name, pass: Boolean(pass), status };
    state.checks = [...state.checks.filter(c => c.name !== name), item];
  }

  async function directions(from, to) {
    const query = new URLSearchParams({ origin: `${from.lat},${from.lng}`, destination: `${to.lat},${to.lng}`, vehicle: 'bike' });
    const response = await request(null, '/directions?' + query);
    if (response.status !== 200) throw Error(`Chỉ đường gặp HTTP ${response.status}.`);
    const result = response.data.routes?.[0];
    const route = decodePolyline(result?.overview_polyline?.points);
    if (distance(from, route[0]) > 250 || distance(to, route.at(-1)) > 250) throw Error('Tuyến lệch điểm lấy hoặc giao.');
    const path = metrics([from, ...route, to]);
    return { ...path, distanceMeters: result.legs?.[0]?.distance?.value ?? path.total,
      durationSeconds: result.legs?.[0]?.duration?.value ?? 0 };
  }

  async function privacy() {
    const outsider = shop ?? actors.find(a => a.kind === 'provider' && a.id !== shipper.id);
    if (!outsider) throw Error('Thiếu tài khoản bên ngoài phiên.');
    const detail = await request(customer, sessionPath());
    const version = detail.data?.session?.version;
    if (detail.status !== 200 || !Number.isInteger(version)) throw Error('Không đọc được phiên từ phía khách.');
    const before = detail.data.events?.length;
    if (state.preorder.id) {
      const response = await request(shipper, '/service-connections/' + state.preorder.id);
      check('Shipper không đọc được phiếu riêng của tiệm', response.status === 403, response.status);
    }
    for (const [label, path, payload, expected] of [
      ['Khách chưa đăng nhập không đọc được vị trí', sessionPath() + '/positions', null, 401],
      ['Tài khoản ngoài phiên không đọc được chi tiết', sessionPath(), null, 403],
      ['Tài khoản ngoài phiên không đọc được vị trí', sessionPath() + '/positions', null, 403],
      ['Tài khoản ngoài phiên không cập nhật được vị trí', sessionPath() + '/position', pickup, 403],
      ['Tài khoản ngoài phiên không gửi được tin nhắn', '/service-connections/commands',
        { type: 'message', sessionId: state.sessionId, expectedVersion: version, text: 'Tin kiểm thử quyền' }, 403],
    ]) {
      const r = await request(expected === 401 ? null : outsider, path, payload);
      check(label, r.status === expected, r.status);
    }
    const readers = [customer, shipper, outsider];
    const events = new Map();
    try {
      await Promise.all(readers.map(async actor => {
        const token = await login(actor);
        await new Promise((resolve, reject) => {
          const socket = io(api + '/service-connections', { auth: { token }, transports: ['websocket'], timeout: 5000, reconnection: false, forceNew: true });
          sockets.add(socket);
          socket.once('connect_error', reject);
          socket.once('connect', resolve);
          socket.on('service-connections:changed', body => {
            if (body.sessionId === state.sessionId) events.set(actor.id, body);
          });
        });
      }));
      await wait(500);
      await message('Đã kết nối giao hộ. Khách có thể theo dõi vị trí và trao đổi tại đây.');
      for (let i = 0; i < 15 && (!events.has(customer.id) || !events.has(shipper.id)); i++) await wait(100);
      await wait(150);
      check('Khách và shipper nhận sự kiện cập nhật đúng kênh',
        [customer, shipper].every(a => events.get(a.id)?.sessionId === state.sessionId && Object.keys(events.get(a.id)).length === 1));
      check('Socket của tài khoản ngoài phiên không nhận cập nhật', !events.has(outsider.id));
      const after = await request(customer, sessionPath());
      check('Thử truy cập ngoài phiên không ghi vào lịch sử', after.data?.events?.length === before + 1);
    } finally {
      for (const socket of sockets) socket.disconnect();
      sockets.clear();
    }
  }

  async function tick() {
    if (closed || busy || state.status !== 'running') return;
    busy = true;
    try {
      const path = paths[leg];
      meters = Math.min(path.total, meters + 60);
      const position = pointAt(path, meters);
      const r = await request(shipper, sessionPath() + '/position', position);
      if (r.status !== 201) throw Error(`Cập nhật vị trí gặp HTTP ${r.status}.`);
      state.updates++;
      if (meters !== path.total) return;
      if (leg === 0) {
        await message('Đã đến điểm lấy và nhận trái cây. Bắt đầu đi giao.');
        state.phase = 'Đã lấy hàng · đang giao';
        leg++;
        meters = 0;
      } else {
        await message('Đã đến điểm giao và giao trái cây.');
        state.phase = 'Đã đến điểm giao';
        state.status = 'arrived';
        check('Shipper tới đúng tọa độ giao', distance(position, dropoff) < 1);
      }
    } catch (error) {
      state.error = error.message;
      state.status = 'paused';
    } finally {
      busy = false;
    }
  }

  async function action(action) {
    if (busy) throw Error('Đang xử lý một bước, thử lại trong giây lát.');
    busy = true;
    state.error = '';
    try {
      if (action === 'preorder-create' && ['idle', 'ready'].includes(state.preorder.status)) {
        if (!shop) throw Error('Thiếu hồ sơ tiệm trái cây đã duyệt.');
        await engine.serving(shop.id, 'ONLINE');
        const preorder = await command(customer, 'createPreorder', {
          serviceId: shop.serviceId, readyAt: new Date(Date.now() + 45 * 60 * 1000).toISOString(),
          items: [{ name: 'Ổi cắt sẵn', quantity: 1 }, { name: 'Xoài cắt sẵn', quantity: 1 }],
          note: 'Đặt trước để trình diễn LOCA',
        });
        state.preorder = { id: preorder.id, status: 'pending' };
      } else if (action === 'preorder-ready' && ['pending', 'accepted'].includes(state.preorder.status)) {
        if (state.preorder.status === 'pending') {
          await command(shop, 'accept', {}, state.preorder.id);
          state.preorder.status = 'accepted';
        }
        await command(shop, 'ready', {}, state.preorder.id);
        state.preorder.status = 'ready';
      } else if (['prepare', 'prepare-public'].includes(action) && ['idle', 'ended'].includes(state.status)) {
        if (!shipper || !pickup) throw Error('Thiếu dịch vụ Giao hộ 24h hoặc vị trí khách hàng.');
        paths = [await directions(shipper.position, pickup), await directions(pickup, dropoff)];
        await engine.serving(shipper.id, 'ONLINE');
        const catalog = await request(customer, '/service-connections/services');
        const courier = catalog.data?.services?.find(service => service.id === shipper.serviceId);
        if (!courier) throw Error('Chưa lấy được cấu hình của Giao hộ 24h.');
        const estimate = deliveryEstimate(paths[1].distanceMeters, paths[1].durationSeconds, courier.connectionDetails);
        const direct = action === 'prepare';
        const created = await command(customer, 'createCollection', {
          ...(direct ? { serviceId: shipper.serviceId } : {}), estimate, summary: 'Giao trái cây · Demo báo cáo', pickup, dropoff,
          pickupAddress: 'Vị trí của tôi', dropoffAddress: 'Điểm giao demo báo cáo', terms: 'Ghi chú demo: có phí gửi xe.',
          ...(state.preorder.id && state.preorder.status === 'ready' ? { linkedPreorderId: state.preorder.id } : {}),
        });
        state.sessionId = created.id;
        Object.assign(state, { updates: 0, checks: [], status: direct ? 'pending' : 'public', estimate,
          mode: direct ? 'direct' : 'public', phase: direct ? 'Chờ shipper nhận yêu cầu' : 'Chờ shipper gửi đề nghị' });
        offerId = undefined;
        leg = 0;
        meters = 0;
      } else if (action === 'offer' && state.status === 'public') {
        const offered = await command(shipper, 'offer', { serviceId: shipper.serviceId, terms: 'Có thể đến lấy trái cây. Phí theo biểu giá tham khảo.' });
        offerId = offered.offers?.find(offer => offer.serviceId === shipper.serviceId)?.id;
        if (!offerId) throw Error('API chưa trả đề nghị của shipper.');
        state.status = 'offered';
        state.phase = 'Khách đang xem đề nghị';
      } else if (action === 'select' && state.status === 'offered') {
        await command(customer, 'selectOffer', { offerId });
        state.status = 'ready';
        state.phase = 'Đã kết nối · chờ mô phỏng di chuyển';
      } else if (action === 'accept' && state.status === 'pending') {
        await command(shipper, 'accept');
        state.status = 'ready';
        state.phase = 'Đã kết nối · chờ mô phỏng di chuyển';
      } else if (action === 'privacy' && ['ready', 'paused', 'arrived'].includes(state.status)) {
        await privacy();
      } else if (action === 'start' && ['ready', 'paused'].includes(state.status)) {
        if (state.status === 'ready') await message('Shipper bắt đầu di chuyển tới điểm lấy.');
        state.status = 'running';
        state.phase = leg ? 'Đã lấy hàng · đang giao' : 'Đang tới điểm lấy';
      } else if (action === 'pause' && state.status === 'running') {
        state.status = 'paused';
      } else if (action === 'end' && ['ready', 'paused', 'arrived'].includes(state.status)) {
        await command(shipper, 'endConnection', { reason: 'Kết thúc phiên demo báo cáo' });
        state.status = 'ended';
        state.phase = 'Đã đóng kết nối';
        const positions = await request(customer, sessionPath() + '/positions');
        check('Sau khi đóng, vị trí riêng được thu hồi', positions.status === 200 && positions.data?.positions?.length === 0);
        const detail = await request(customer, sessionPath());
        const version = detail.data?.session?.version;
        check('Sau khi đóng, thành viên không thấy chat', detail.status === 200 && !detail.data?.events?.some(event => event.type === 'message'));
        const late = await request(shipper, '/service-connections/commands', {
          type: 'message', sessionId: state.sessionId, expectedVersion: version, text: 'Kiểm tra sau khi đóng',
        });
        check('Sau khi đóng, shipper không gửi thêm chat', late.status === 409, late.status);
        const reviewed = await request(admin, sessionPath());
        check('Quản trị viên xem được lịch sử chat đã phát sinh', reviewed.status === 200 && reviewed.data?.events?.some(event => event.type === 'message'));
      } else {
        throw Error('Thao tác không phù hợp với trạng thái hiện tại.');
      }
    } finally {
      busy = false;
    }
  }

  timer = setInterval(() => void tick(), 800);
  return {
    action,
    state() {
      const preorderQuery = 'layers=services&preorder=' + (state.preorder.id || '1');
      const query = state.sessionId ? 'layers=services&delivery=' + state.sessionId : undefined;
      return { ...state, busy, accountCount: accounts.length, unavailable,
        links: { customer: web(ports[0], query), shipper: web(ports[1], query),
          outsider: web(ports[2], query), shop: web(ports[2], preorderQuery), preorderCustomer: web(ports[0], preorderQuery), tourism: web(ports[0], 'layers=tourism') } };
    },
    close() {
      closed = true;
      clearInterval(timer);
      for (const socket of sockets) socket.disconnect();
    },
  };
}
