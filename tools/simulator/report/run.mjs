import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { SimulatorEngine } from '../control/engine.mjs';
import { createControlServer } from '../control/server.mjs';
import { database, docker, postgres, redis, roster, snapshot } from './snapshot.mjs';
import { createReport } from './report.mjs';

console.error('LOCA Demo độc lập đã ngừng. Dùng Giả lập thực tế trong ứng dụng Admin, đăng nhập ADMIN.');
process.exit(1);

const root = resolve(import.meta.dirname, '../../..');
const api = 'http://127.0.0.1:3096';
const ports = [5196, 5197, 5198];
const ownContainers = [];
const children = [];
let server, engine, report, folder, closing;
const hostEnv = { PATH: process.env.PATH, LANG: 'C.UTF-8', NODE_ENV: 'development' };

function child(program, args, options) {
  const process = spawn(program, args, { ...options, stdio: ['ignore', 'ignore', 'ignore'] });
  const done = new Promise(resolve => {
    process.once('exit', resolve);
    process.once('error', resolve);
  });
  children.push({ process, done });
  done.then(() => { if (!closing) void stop(1, 'Một tiến trình demo đã thoát.'); });
}

function stop(code, message) {
  if (closing) return closing;
  closing = (async () => {
    if (message) console.error(message);
    report?.close();
    server?.close();
    try { await engine?.close(); } catch { code = 1; }
    for (const item of children) item.process.kill('SIGTERM');
    await Promise.race([Promise.all(children.map(item => item.done)), wait(2000, null, { ref: false })]);
    for (const item of children) if (item.process.exitCode === null) item.process.kill('SIGKILL');
    for (const name of ownContainers.reverse()) {
      try { docker(['stop', '-t', '2', name]); }
      catch { console.error('Cần kiểm tra việc dọn container ' + name); code = 1; }
    }
    if (folder) await rm(folder, { recursive: true, force: true });
    process.exit(code);
  })();
  return closing;
}

async function ready(check) {
  for (let count = 0; count < 45; count++) {
    try { if (await check()) return; } catch {}
    await wait(700);
  }
  throw Error('Một dịch vụ demo không sẵn sàng.');
}

for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => void stop(0));

let step = 'đọc danh sách tài khoản';
try {
  const requestedAccounts = roster();
  const password = randomBytes(32).toString('hex');
  folder = await mkdtemp(resolve(tmpdir(), 'loca-report-'));
  step = 'khởi động PostgreSQL và Redis cách ly';
  docker(['run', '--rm', '-d', '--name', postgres, '-p', '127.0.0.1:55496:5432',
    '--tmpfs', '/var/lib/postgresql/data', '-e', 'POSTGRES_DB=' + database,
    '-e', 'POSTGRES_PASSWORD=' + password, 'postgis/postgis:16-3.4-alpine']);
  ownContainers.push(postgres);
  docker(['run', '--rm', '-d', '--name', redis, '-p', '127.0.0.1:56396:6379',
    '--tmpfs', '/data', 'redis:7-alpine', 'redis-server', '--save', '', '--appendonly', 'no']);
  ownContainers.push(redis);
  await ready(() => docker(['exec', postgres, 'pg_isready', '-h', '127.0.0.1', '-U', 'postgres', '-d', database]).includes('accepting'));
  step = 'sao chép danh mục và hồ sơ đã duyệt';
  const { actors, accounts, unavailable } = snapshot(requestedAccounts);
  if (unavailable.length) console.log('Không có bản ghi đang hoạt động cho: ' + unavailable.join(', '));
  console.log(`Đã sao chép ${accounts.length} tài khoản và tìm thấy ${actors.filter(a => a.serviceId).length} dịch vụ có thể điều khiển.`);
  step = 'khởi động API demo';
  child(process.execPath, [resolve(import.meta.dirname, 'api.mjs')], {
    cwd: folder, env: { ...hostEnv, DATABASE_HOST: '127.0.0.1', DATABASE_PORT: '55496',
      DATABASE_USER: 'postgres', DATABASE_PASSWORD: password, DATABASE_NAME: database,
      REDIS_HOST: '127.0.0.1', REDIS_PORT: '56396', JWT_ACCESS_SECRET: randomBytes(48).toString('hex'),
      BOOKING_SIMULATION: 'true', CORS_ORIGINS: ports.map(port => 'http://127.0.0.1:' + port).join(',') },
  });
  await ready(async () => (await fetch(api + '/services/categories', { signal: AbortSignal.timeout(1000) })).ok);
  step = 'khởi động web và bảng điều khiển';
  for (const port of ports) {
    child(process.execPath, [resolve(root, 'apps/web/node_modules/vite/bin/vite.js'), '--host', '127.0.0.1',
      '--port', String(port), '--strictPort', '--mode', 'report',
      '--config', resolve(import.meta.dirname, 'vite.config.mjs')], {
      cwd: resolve(root, 'apps/web'), env: { ...hostEnv, VITE_API_BASE_URL: api, LOCA_REPORT_VITE_CACHE: resolve(folder, 'vite-' + port) },
    });
  }
  const motionActors = actors.map(actor => actor.label === 'Giao hộ 24h'
    ? { ...actor, mode: 'stationary', waypoints: [actor.position] } : actor);
  engine = new SimulatorEngine({ apiBaseUrl: api, actors: motionActors });
  report = createReport({ api, accounts, actors, engine, ports, unavailable });
  server = createControlServer(engine, { port: 5195, report });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(5195, '127.0.0.1', resolve);
  });
  engine.startTimer();
  await Promise.all(ports.map(port => ready(async () => (await fetch('http://127.0.0.1:' + port, { signal: AbortSignal.timeout(1000) })).ok)));
  console.log('Bảng điều khiển LOCA Demo http://127.0.0.1:5195 · Ctrl+C để dọn phiên.');
} catch (error) {
  const detail = error.message.startsWith('Ảnh chụp demo') ? error.message : null;
  await stop(1, `Không hoàn tất bước ${step}.${detail ? ' ' + detail : ''}`);
}
