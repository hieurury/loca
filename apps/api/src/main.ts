import * as dotenv from 'dotenv';
import * as path from 'path';
import * as fs from 'fs';
import { fileURLToPath } from 'url';

// Nap file .env tu nhieu vi tri kha di (root monorepo, apps/api, hoac thu muc build)
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envCandidates = [
  path.resolve(process.cwd(), '.env'),
  path.resolve(process.cwd(), 'apps/api/.env'),
  path.resolve(__dirname, '../.env'),
  path.resolve(__dirname, '../../.env'),
];

for (const envPath of envCandidates) {
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath });
  }
}
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // Serve static files tu thu muc uploads/ tai path /uploads/*
  // Them security headers: ngan MIME sniffing va Content-Type injection
  const uploadsDir = path.resolve(process.cwd(), 'uploads');
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }
  app.useStaticAssets(uploadsDir, {
    prefix: '/uploads',
    setHeaders: (res) => {
      // Ngan trinh duyet doan dinh dang file (chong MIME sniffing attack)
      res.setHeader('X-Content-Type-Options', 'nosniff');
      // Hien thi inline (cho phep anh hien thi tren browser)
      res.setHeader('Content-Disposition', 'inline');
      // Cache 7 ngay cho assets tinh (uploads thay doi theo ten file random)
      res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
    },
  });

  // CORS: whitelist origin lay tu bien moi truong CORS_ORIGINS
  // Dev: mac dinh cho phep localhost:5173 va localhost:5174
  // Production: bat buoc thiet lap CORS_ORIGINS trong .env
  const corsOriginRaw = process.env.CORS_ORIGINS;
  const corsOrigins = corsOriginRaw
    ? corsOriginRaw.split(',').map((o) => o.trim()).filter(Boolean)
    : ['http://localhost:5173', 'http://localhost:5174'];

  app.enableCors({
    origin: (origin, callback) => {
      // Cho phep curl/postman/health check khi khong co origin header
      if (!origin) return callback(null, true);
      if (corsOrigins.includes(origin)) return callback(null, true);
      callback(new Error(`CORS: Origin '${origin}' khong duoc phep. Vui long them vao CORS_ORIGINS.`));
    },
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    credentials: true,
  });

  // Bat ValidationPipe toan cuc
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  const port = process.env.PORT ?? 3000;
  await app.listen(port);
  console.log(`LOCA API dang chay tai: http://localhost:${port}`);
}

await bootstrap();
