import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export const AI_CONFIG_TOKEN = 'LOCA_AI_CONFIG';

export class AiChatHistoryItemDto {
  @ApiProperty({ enum: ['user', 'assistant'] })
  @IsIn(['user', 'assistant'], {
    message: 'Vai trò lịch sử chỉ được phép là user hoặc assistant.',
  })
  role: 'user' | 'assistant';

  @ApiProperty({ maxLength: 2000 })
  @IsString({ message: 'Nội dung lịch sử phải là chuỗi ký tự.' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @MinLength(1, { message: 'Nội dung tin nhắn lịch sử không được rỗng.' })
  @MaxLength(2000, {
    message: 'Mỗi tin nhắn lịch sử tối đa 2000 ký tự.',
  })
  content: string;
}

export class AiUserLocationDto {
  @ApiProperty({ example: 10.0299, minimum: -90, maximum: 90 })
  @Type(() => Number)
  @IsNumber({}, { message: 'Vĩ độ lat phải là số hợp lệ.' })
  @Min(-90, { message: 'Vĩ độ lat phải nằm trong [-90, 90].' })
  @Max(90, { message: 'Vĩ độ lat phải nằm trong [-90, 90].' })
  lat: number;

  @ApiProperty({ example: 105.7706, minimum: -180, maximum: 180 })
  @Type(() => Number)
  @IsNumber({}, { message: 'Kinh độ lng phải là số hợp lệ.' })
  @Min(-180, { message: 'Kinh độ lng phải nằm trong [-180, 180].' })
  @Max(180, { message: 'Kinh độ lng phải nằm trong [-180, 180].' })
  lng: number;
}

export class AiChatContextDto {
  @ApiPropertyOptional({ type: AiUserLocationDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => AiUserLocationDto)
  userLocation?: AiUserLocationDto;

  @ApiPropertyOptional({ enum: ['tourism', 'services', 'both'] })
  @IsOptional()
  @IsIn(['tourism', 'services', 'both'])
  discoveryMode?: 'tourism' | 'services' | 'both';

  @ApiPropertyOptional({ enum: ['planning', 'realtime'] })
  @IsOptional()
  @IsIn(['planning', 'realtime'])
  modeHint?: 'planning' | 'realtime';

  @ApiPropertyOptional({
    description: 'Bán kính radar hiện tại người dùng đang chọn trên bản đồ (km)',
    minimum: 0.5,
    maximum: 100,
    example: 3,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'radarRadiusKm phải là số hợp lệ.' })
  @Min(0.5)
  @Max(100)
  radarRadiusKm?: number;
}

export class AiChatRequestDto {
  @ApiProperty({
    minLength: 1,
    maxLength: 2000,
    example:
      'Tôi sắp tới có chuyến đi An Giang 2 ngày để công tác, muốn trải nghiệm ẩm thực đặc sản và tìm nơi ở quanh Tri Tôn.',
  })
  @IsString({ message: 'Tin nhắn phải là chuỗi ký tự.' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @MinLength(1, { message: 'Vui lòng nhập nội dung câu hỏi cho trợ lý AI.' })
  @MaxLength(2000, { message: 'Câu hỏi tối đa 2000 ký tự.' })
  message: string;

  @ApiPropertyOptional({ type: [AiChatHistoryItemDto], maxItems: 10 })
  @IsOptional()
  @IsArray({ message: 'history phải là mảng hội thoại.' })
  @ArrayMaxSize(10, { message: 'Chỉ lưu tối đa 10 lượt hội thoại gần nhất.' })
  @ValidateNested({ each: true })
  @Type(() => AiChatHistoryItemDto)
  history?: AiChatHistoryItemDto[];

  @ApiPropertyOptional({ type: AiChatContextDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => AiChatContextDto)
  context?: AiChatContextDto;
}

export class AiAdminReindexDto {
  @ApiPropertyOptional({ enum: ['all', 'tourism', 'service'], default: 'all' })
  @IsOptional()
  @IsIn(['all', 'tourism', 'service'], {
    message: 'sourceType chỉ hỗ trợ all, tourism hoặc service.',
  })
  sourceType?: 'all' | 'tourism' | 'service';

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean({ message: 'force phải là kiểu boolean.' })
  force?: boolean;
}
