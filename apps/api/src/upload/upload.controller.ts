import {
  Controller,
  Post,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import * as path from 'path';
import * as fs from 'fs';
import { randomBytes } from 'crypto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB

/**
 * Magic bytes de nhan biet dinh dang anh that su cua file.
 * Khong tin tuong file.mimetype hoac originalname vi co the bi gia mao.
 */
const IMAGE_SIGNATURES: Array<{
  ext: string;
  mimeType: string;
  check: (buf: Buffer) => boolean;
}> = [
  {
    ext: '.jpg',
    mimeType: 'image/jpeg',
    check: (buf) =>
      buf.length >= 3 &&
      buf[0] === 0xff &&
      buf[1] === 0xd8 &&
      buf[2] === 0xff,
  },
  {
    ext: '.png',
    mimeType: 'image/png',
    check: (buf) =>
      buf.length >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a,
  },
  {
    ext: '.gif',
    mimeType: 'image/gif',
    check: (buf) =>
      buf.length >= 6 &&
      ((buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38 && buf[4] === 0x37 && buf[5] === 0x61) || // GIF87a
        (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38 && buf[4] === 0x39 && buf[5] === 0x61)),  // GIF89a
  },
  {
    ext: '.webp',
    mimeType: 'image/webp',
    check: (buf) =>
      buf.length >= 12 &&
      buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46 && // RIFF
      buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50,  // WEBP
  },
];

/**
 * Kiem tra magic bytes cua buffer anh.
 * @returns { ext, mimeType } neu hop le, null neu khong phai anh.
 */
function detectImageType(buffer: Buffer): { ext: string; mimeType: string } | null {
  for (const sig of IMAGE_SIGNATURES) {
    if (sig.check(buffer)) {
      return { ext: sig.ext, mimeType: sig.mimeType };
    }
  }
  return null;
}

import { ApiTags } from '@nestjs/swagger';

@ApiTags('upload')
@Controller('upload')
@UseGuards(JwtAuthGuard)
export class UploadController {
  /**
   * POST /upload/image
   * Upload anh (avatar hoac background) - yeu cau dang nhap.
   * Toa he thong:
   *   1. Dung memoryStorage de nhan buffer truoc.
   *   2. Kiem tra magic bytes de xac dinh loai that su.
   *   3. Chi ghi file sau khi xac nhan la anh hop le.
   *   4. Tra ve URL tuong doi hoac dua tren API_BASE_URL.
   */
  @Post('image')
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: {
        fileSize: MAX_FILE_SIZE,
        files: 1,
      },
    }),
  )
  async uploadImage(@UploadedFile() file: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException('Vui long chon file anh de tai len');
    }

    // Kiem tra magic bytes de xac nhan loai file that su
    const detected = detectImageType(file.buffer);
    if (!detected) {
      throw new BadRequestException(
        'File khong duoc nhan dang la anh hop le (JPEG, PNG, GIF, WebP). Vui long kiem tra lai file.',
      );
    }

    // Ten file: random hex + duoi file suy ra tu magic bytes (KHONG lay tu originalname)
    const safeName = randomBytes(16).toString('hex');
    const filename = `${safeName}${detected.ext}`;

    // Ghi file vao thu muc uploads sau khi xac nhan hop le
    const uploadsDir = path.resolve(process.cwd(), 'uploads');
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }
    const filePath = path.join(uploadsDir, filename);
    fs.writeFileSync(filePath, file.buffer);

    // Tra URL tuong doi hoac tuyet doi tuy moi truong
    const baseUrl = process.env.API_BASE_URL;
    // Trong production bat buoc co API_BASE_URL
    if (process.env.NODE_ENV === 'production' && !baseUrl) {
      // Xoa file vua ghi tranh rac
      try { fs.unlinkSync(filePath); } catch {}
      throw new BadRequestException('Cau hinh server khong hop le: API_BASE_URL chua duoc thiet lap');
    }

    const url = baseUrl
      ? `${baseUrl}/uploads/${filename}`
      : `/uploads/${filename}`;

    return {
      url,
      filename,
      size: file.size,
      mimeType: detected.mimeType,
    };
  }
}
