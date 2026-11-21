import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { connectMapRuntime } from '../../acceptance/loopback-map-proxy.mjs';

const root = resolve(import.meta.dirname, '../../..');
const require = createRequire(resolve(root, 'apps/api/package.json'));
require('reflect-metadata');
const { NestFactory } = require('@nestjs/core');
const { ValidationPipe, ServiceUnavailableException } = require('@nestjs/common');
const { AppModule } = await import('../../../apps/api/dist/app.module.js');
const { MapService } = await import('../../../apps/api/dist/map/map.service.js');

if (process.env.DATABASE_NAME !== 'loca_report_demo' || process.env.DATABASE_HOST !== '127.0.0.1'
    || process.env.DATABASE_PORT !== '55496' || process.env.REDIS_PORT !== '56396') {
  throw Error('Chỉ khởi động API với cơ sở dữ liệu và Redis riêng của demo.');
}
const app = await NestFactory.create(AppModule, { logger: ['error'], abortOnError: false });
connectMapRuntime(app.get(MapService), 'http://127.0.0.1:3000', () => new ServiceUnavailableException('API bản đồ cục bộ chưa sẵn sàng.'));
await mkdir('uploads', { recursive: true });
app.useStaticAssets(resolve('uploads'), { prefix: '/uploads' });
app.enableCors({ origin: process.env.CORS_ORIGINS.split(','), credentials: true });
app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
await app.listen(3096, '127.0.0.1');
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => {
  app.getHttpServer().closeAllConnections?.();
  void app.close().finally(() => process.exit());
});
