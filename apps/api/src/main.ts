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
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { isAllowedOrigin } from './common/cors-origin.js';

const processLogger = new Logger('Process');

function redactSensitiveText(input: string): string {
  return input
    .replace(/AIza[0-9A-Za-z_-]{16,}/g, '[REDACTED]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/\bsk-[A-Za-z0-9_-]{12,}/g, '[REDACTED]')
    .replace(/([?&](?:key|api_key|token)=)[^&\s]+/gi, '$1[REDACTED]');
}

process.on('unhandledRejection', (reason) => {
  const raw =
    reason instanceof Error
      ? reason.message
      : typeof reason === 'string'
        ? reason
        : 'Unknown unhandledRejection';
  processLogger.error(
    `Unhandled rejection captured cleanly (server kept alive): ${redactSensitiveText(raw).slice(0, 300)}`,
  );
});

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // Tang gioi han kich thuoc body JSON/urlencoded (mac dinh Express la 100kb,
  // khong du cho payload nhap du lieu du lich toi da 5 MB / 200 dong).
  app.useBodyParser('json', { limit: '10mb' });
  app.useBodyParser('urlencoded', { extended: true, limit: '10mb' });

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

  app.enableCors({
    origin: (origin, callback) => {
      if (isAllowedOrigin(origin)) return callback(null, true);
      callback(new Error(`CORS: Origin '${origin}' không được phép. Kiểm tra CORS_ORIGINS.`));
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

  // Thiet lap Swagger OpenAPI Documentation
  const { DocumentBuilder, SwaggerModule } = await import('@nestjs/swagger');
  const swaggerConfig = new DocumentBuilder()
    .setTitle('LOCA LBS Platform API')
    .setDescription(
      'Hệ thống API RESTful nền tảng LOCA - Bản đồ số và tìm kiếm dịch vụ tiện ích dựa trên vị trí (Location-Based Services).\n\n' +
      '### Các phân hệ chính:\n' +
      '- **Auth**: Xác thực tài khoản (JWT, Refresh Token), Hồ sơ người dùng, Quản lý bảo mật & mật khẩu.\n' +
      '- **Services**: Đăng ký, tra cứu dịch vụ theo tọa độ/bán kính, quản lý trạng thái vận hành.\n' +
      '- **Admin**: Quản trị hệ thống, phê duyệt dịch vụ, nhật ký kiểm duyệt.\n' +
      '- **Map**: Tích hợp Goong Maps, Geocoding, Directions.\n' +
      '- **Upload**: Tải lên hình ảnh đại diện và bìa dịch vụ.\n' +
      '- **Health**: Kiểm tra tình trạng máy chủ và kết nối cơ sở dữ liệu.\n',
    )
    .setVersion('1.0.0')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        name: 'Authorization',
        description: 'Nhập JWT Access Token (VD: Bearer <token>)',
        in: 'header',
      },
      'access-token',
    )
    .addTag('auth', 'Các API quản lý xác thực, đăng ký, đăng nhập và bảo mật người dùng')
    .addTag('services', 'Các API dịch vụ tiện ích, danh mục và quản lý hiển thị vị trí')
    .addTag('admin', 'Các API quản trị hệ thống và kiểm duyệt dịch vụ')
    .addTag('map', 'Các API bản đồ Goong, định vị và dẫn đường')
    .addTag('ai', 'Trợ lý AI lập lịch trình và khám phá địa phương LOCA')
    .addTag('upload', 'Các API tải lên hình ảnh và tệp đính kèm')
    .addTag('health', 'API kiểm tra tình trạng kết nối và máy chủ')
    .build();

  const swaggerDocument = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('docs', app, swaggerDocument, {
    swaggerOptions: {
      persistAuthorization: true,
      docExpansion: 'list',
      filter: true,
      showRequestDuration: true,
    },
    customSiteTitle: 'LOCA API - OpenAPI Documentation',
  });
  SwaggerModule.setup('api/docs', app, swaggerDocument, {
    swaggerOptions: {
      persistAuthorization: true,
      docExpansion: 'list',
      filter: true,
      showRequestDuration: true,
    },
    customSiteTitle: 'LOCA API - OpenAPI Documentation',
  });

  const port = process.env.PORT ?? 3000;
  await app.listen(port);
  console.log(`LOCA API dang chay tai: http://localhost:${port}`);
  console.log(`LOCA Swagger Docs: http://localhost:${port}/docs`);
}

await bootstrap();
