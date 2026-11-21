import { describe, it, expect } from "vitest";
import { serviceStatus } from "./service-status";
describe("category serving state", () => {
  it("food busy accepts with wait copy, travel busy refuses new requests", () => {
    const food = serviceStatus({
      categorySlug: "an-uong",
      isActive: true,
      operatingStatus: "BUSY",
    });
    expect(food.accepting).toBe(true);
    expect(food.waiting).toBe(true);
    expect(food.label).toContain("cần chờ");
    expect(
      serviceStatus({ categorySlug: "di-chuyen", operatingStatus: "BUSY" })
        .accepting,
    ).toBe(false);
  });
  it("paused remains distinct from offline and blocks new requests", () => {
    const paused = serviceStatus({ operatingStatus: "PAUSED", online: true });
    expect(paused.badge).toBe("pause");
    expect(paused.accepting).toBe(false);
    expect(
      serviceStatus({ operatingStatus: "AVAILABLE", online: false }).label,
    ).toBe("Offline");
  });
});
