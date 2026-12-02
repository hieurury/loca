import { describe, expect, it } from 'vitest';
import {
  clampDistanceKm,
  extractProvinceFromAddress,
  findMatchingServiceConstraint,
  findMatchingServiceConstraintForEntity,
  formatTripPlanConfigSummary,
  needsCurrentProvinceHint,
  normalizeTripPlanConfig,
} from './constraints.util.js';

describe('AI LLM-configured planning constraints helpers', () => {
  it('detects when a prompt needs current province lookup', () => {
    expect(
      needsCurrentProvinceHint('Trong tỉnh này có quán ăn nào ngon không?'),
    ).toBe(true);
    expect(
      needsCurrentProvinceHint('Gợi ý chuyến đi sang tỉnh khác cuối tuần'),
    ).toBe(true);
    expect(
      needsCurrentProvinceHint(
        'Tôi muốn lên lịch đi chơi quanh Cần Thơ trong ngày, cần 1 quán ăn khoảng gần đây 500m',
      ),
    ).toBe(false);
    expect(needsCurrentProvinceHint('Xin chào')).toBe(false);
  });

  it('extracts province/city name from Goong compound or formatted address', () => {
    expect(
      extractProvinceFromAddress('Số 1 Hai Bà Trưng', { province: 'Cần Thơ' }),
    ).toBe('Cần Thơ');
    expect(
      extractProvinceFromAddress(
        'Đường Hai Bà Trưng, Ninh Kiều, Cần Thơ, Việt Nam',
      ),
    ).toBe('Cần Thơ');
    expect(
      extractProvinceFromAddress('Đường Tỉnh 948, Tri Tôn, An Giang, Vietnam'),
    ).toBe('An Giang');
  });

  it('normalizes mixed LLM config (province tourism + 500m user-location food service)', () => {
    const config = normalizeTripPlanConfig(
      {
        daysCount: 1,
        overallAreaScope: 'mixed',
        targetArea: 'Cần Thơ',
        sequencePreference: 'play_then_eat',
        preferences: ['sông nước', 'sông nước', 'ẩm thực địa phương'],
        tourism: {
          anchor: 'target_area',
          areaName: 'Cần Thơ',
        },
        services: [
          {
            anchor: 'user_location',
            maxDistanceKm: 0.5,
            categorySlugOrCode: 'AN-UONG',
            minCount: 1,
          },
          {
            anchor: 'current_province',
            categorySlugOrCode: 'di-chuyen',
          },
        ],
      },
      'Hậu Giang',
    );

    expect(config.daysCount).toBe(1);
    expect(config.overallAreaScope).toBe('mixed');
    expect(config.sequencePreference).toBe('play_then_eat');
    expect(config.preferences).toEqual(['sông nước', 'ẩm thực địa phương']);
    expect(config.tourism).toEqual({
      anchor: 'target_area',
      areaName: 'Cần Thơ',
      maxDistanceKm: null,
      categorySlugOrCode: null,
      minCount: null,
      mode: null,
    });
    expect(config.services[0]).toMatchObject({
      anchor: 'user_location',
      maxDistanceKm: 0.5,
      categorySlugOrCode: 'an-uong',
      minCount: 1,
    });
    expect(config.services[1]).toMatchObject({
      anchor: 'current_province',
      areaName: 'Hậu Giang',
      categorySlugOrCode: 'di-chuyen',
    });

    expect(clampDistanceKm(0.02)).toBe(0.1);
    expect(clampDistanceKm(0.5)).toBe(0.5);
  });

  it('matches service constraints cleanly by slug or food entity cues without leaking across categories', () => {
    const config = normalizeTripPlanConfig({
      overallAreaScope: 'mixed',
      services: [
        {
          anchor: 'user_location',
          maxDistanceKm: 0.5,
          categorySlugOrCode: 'an-uong',
          minCount: 1,
        },
      ],
    });

    expect(findMatchingServiceConstraint(config, 'an-uong')?.maxDistanceKm).toBe(
      0.5,
    );
    expect(findMatchingServiceConstraint(config, 'di-chuyen')).toBeNull();
    expect(
      findMatchingServiceConstraintForEntity(config, {
        categoryName: 'Cà phê / Trà sữa',
        serviceTypeName: 'Xe cà phê',
      })?.maxDistanceKm,
    ).toBe(0.5);
    expect(
      findMatchingServiceConstraintForEntity(config, {
        categorySlugOrCode: 'di-chuyen',
        categoryName: 'Di chuyển',
      }),
    ).toBeNull();
  });

  it('formats compact Vietnamese read-only summary labels for UI chips', () => {
    const config = normalizeTripPlanConfig({
      daysCount: 1,
      overallAreaScope: 'mixed',
      targetArea: 'Cần Thơ',
      sequencePreference: 'play_then_eat',
      tourism: {
        anchor: 'target_area',
        areaName: 'Cần Thơ',
      },
      services: [
        {
          anchor: 'user_location',
          maxDistanceKm: 0.5,
          categorySlugOrCode: 'an-uong',
          minCount: 1,
        },
      ],
    });

    expect(formatTripPlanConfigSummary(config)).toEqual([
      '1 ngày',
      'Tham quan: Cần Thơ',
      'Ăn uống: ≤ 500 m quanh bạn',
      'Thứ tự: Đi chơi trước, ăn sau',
    ]);
  });
});
