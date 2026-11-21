import { BadRequestException } from '@nestjs/common';
import type { EntityManager } from 'typeorm';

const reference = /^media:([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/;

export function mediaIds(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > 3 || new Set(value).size !== value.length)
    throw new BadRequestException('Chọn tối đa 3 tệp khác nhau');
  return value.map(item => {
    const id = typeof item === 'string' ? reference.exec(item)?.[1] : null;
    if (!id) throw new BadRequestException('Tệp đính kèm không hợp lệ');
    return id;
  });
}

export async function verifyMedia(m: EntityManager, owner: string, value: unknown, purpose: "report" | "review") {
  const ids = mediaIds(value);
  if (ids.length) {
    const rows = await m.query('SELECT id FROM feedback.media WHERE owner_id=$1 AND id=ANY($2::uuid[]) AND purpose=$3 FOR SHARE', [owner, ids, purpose]);
    if (rows.length !== ids.length) throw new BadRequestException('Tệp đính kèm không thuộc tài khoản');
  }
  return ids.map(id => 'media:' + id);
}

export function mediaType(bytes: Buffer): string {
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'image/png';
  if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  if (bytes.length >= 16 && bytes.toString('ascii', 4, 8) === 'ftyp' && ['isom', 'iso2', 'mp41', 'mp42', 'avc1'].includes(bytes.toString('ascii', 8, 12))) return 'video/mp4';
  throw new BadRequestException('Chỉ hỗ trợ ảnh JPEG, PNG, WebP và video MP4');
}
