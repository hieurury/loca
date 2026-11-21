import { describe, it, expect } from "vitest";
import { simulationPointFromFields } from "../../admin/src/services/simulation-point";
describe("Admin simulation coordinate entry", () => {
  it("accepts typed strings, numeric v-model values and zero coordinates", () => {
    expect(simulationPointFromFields("10.033482", "105.788286")).toEqual({
      lat: 10.033482,
      lng: 105.788286,
    });
    expect(simulationPointFromFields(10.033482, 105.788286)).toEqual({
      lat: 10.033482,
      lng: 105.788286,
    });
    expect(simulationPointFromFields(0, "0")).toEqual({ lat: 0, lng: 0 });
  });
  it("rejects empty, non-finite, wrong type and out-of-range inputs without throwing", () => {
    for (const [lat, lng] of [
      ["", 105],
      [" ", 105],
      [10, ""],
      [NaN, 105],
      [Infinity, 105],
      [91, 105],
      [10, 181],
      [null, 105],
      [true, 105],
      [{}, 105],
    ])
      expect(simulationPointFromFields(lat, lng)).toBeNull();
  });
});
