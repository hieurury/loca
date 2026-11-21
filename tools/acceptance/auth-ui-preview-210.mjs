/** Isolated auth UI preview. No .env, real SMTP, database, or persistent accounts. */
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { mkdirSync } from 'node:fs';

const root = resolve(import.meta.dirname, '../..');
const require = createRequire(resolve(root, 'apps/web/package.json'));
const { createServer } = await import(require.resolve('vite'));
const { default: vue } = await import(require.resolve('@vitejs/plugin-vue'));
const { default: tailwind } = await import(require.resolve('@tailwindcss/vite'));
const envDir = '/tmp/loca-auth-210-empty-env';
mkdirSync(envDir, { recursive: true });
const servers = [];
for (const [app, port] of [['web', 5200], ['admin', 5201]]) {
  const project = resolve(root, 'apps', app);
  const server = await createServer({
    configFile: false, root: project, envDir,
    plugins: [vue(), tailwind(), {
      name: 'auth-preview-210',
      configureServer(s) {
        s.middlewares.use((req, res, next) => {
          if (!req.url?.startsWith('/fixture/')) return next();
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          const path = new URL(req.url, 'http://localhost').pathname;
          if (req.method === 'POST' && ['/fixture/auth/forgot-password', '/fixture/auth/resend-verification'].includes(path)) {
            res.end(JSON.stringify({success:true,message:'Đã tiếp nhận yêu cầu thử giao diện. Không gửi email thật.'})); return;
          }
          if (req.method === 'POST' && path === '/fixture/auth/verify-email') {
            res.end(JSON.stringify({success:true,message:'Đã xác thực trong bản xem thử.'})); return;
          }
          if (req.method === 'GET') { res.end(JSON.stringify({items:[],total:0,features:[]})); return; }
          res.statusCode = 405; res.end(JSON.stringify({message:'Bản xem thử không thay đổi tài khoản hoặc mật khẩu.'}));
        });
      },
    }],
    resolve: { alias: {'@': resolve(project, 'src')} },
    define: {'import.meta.env.VITE_API_BASE_URL': JSON.stringify(`http://127.0.0.1:${port}/fixture`)},
    server: {host:'127.0.0.1',port,strictPort:true,fs:{allow:[root]}},
  });
  await server.listen(); servers.push(server);
  console.log(`${app}: http://127.0.0.1:${port}/login (isolated fixture)`);
}
for (const signal of ['SIGINT','SIGTERM']) process.on(signal, async () => {
  await Promise.all(servers.map(server => server.close())); process.exit(0);
});
