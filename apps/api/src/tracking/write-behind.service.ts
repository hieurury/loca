import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { RedisGeoService } from './redis-geo.service.js';

@Injectable()
export class WriteBehindService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(WriteBehindService.name);
  private flushTimer: NodeJS.Timeout | null = null;
  private isFlushing = false;

  constructor(
    private readonly redisGeoService: RedisGeoService,
    private readonly dataSource: DataSource,
  ) {}

  onModuleInit(): void {
    // Chu kỳ ghi trễ (Write-behind) định kỳ mỗi 15 giây vào PostgreSQL
    this.flushTimer = setInterval(() => {
      this.flushToDatabase().catch((err) => {
        this.logger.error('Lỗi khi ghi trễ tọa độ GPS vào PostgreSQL:', err);
      });
    }, 15000);

    this.logger.log('WriteBehindService đã khởi tạo (chu kỳ 15s/lần flush).');
  }

  async onModuleDestroy(): Promise<void> {
    if (this.flushTimer) {
      clearInterval(this.flushTimer);
      this.flushTimer = null;
    }
    // Flush nốt dữ liệu còn tồn đọng trước khi shutdown
    await this.flushToDatabase();
  }

  async flushToDatabase(): Promise<void> {
    if (this.isFlushing) return;
    this.isFlushing = true;

    try {
      const dirtyItems = this.redisGeoService.drainDirtyServices();
      if (!dirtyItems || dirtyItems.length === 0) {
        return;
      }

      this.logger.debug(`Bắt đầu flush ${dirtyItems.length} dịch vụ GPS vào cơ sở dữ liệu...`);

      // Cập nhật theo batch
      const batchSize = 50;
      for (let i = 0; i < dirtyItems.length; i += batchSize) {
        const batch = dirtyItems.slice(i, i + batchSize);
        await Promise.all(
          batch.map(async (item) => {
            try { await this.dataSource.query(
              `UPDATE service_presence
               SET live_location = ST_SetSRID(ST_MakePoint($2, $3), 4326)::geography,
                   location_updated_at = $4
               WHERE service_id = $1
                 AND (location_updated_at IS NULL OR location_updated_at <= $4)`,
              [item.serviceId, item.longitude, item.latitude, item.lastUpdated],
            ); } catch (error) {
              this.redisGeoService.restoreDirtyServices([item]);
              this.logger.error('Không lưu được vị trí; đã đưa vào hàng đợi thử lại', error);
            }
          }),
        );
      }

      this.logger.debug(`Đã xử lý lượt ghi ${dirtyItems.length} vị trí GPS; bản ghi lỗi được giữ để thử lại.`);
    } catch (error) {
      this.logger.error('Lỗi trong quá trình thực thi flushToDatabase:', error);
    } finally {
      this.isFlushing = false;
    }
  }
}
