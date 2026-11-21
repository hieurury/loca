import { shallowRef, ref } from "vue";
// The workspace owns the canvas. KeepAlive retains that owner across auth/profile routes.
// Keep the Goong instance out of deep reactive proxies and never create one per layer.
export type DiscoveryMode = "tourism" | "services" | "both";
export const workspaceMap = shallowRef<any>(null);
export const discoveryMode = ref<DiscoveryMode>("both");
export function validDiscoveryMode(value: unknown): DiscoveryMode {
  return value === "services" || value === "tourism" ? value : "both";
}
export type Bounds = [number, number, number, number];
export function containsBounds(outer: Bounds, inner: Bounds) {
  return (
    outer[0] <= inner[0] &&
    outer[1] <= inner[1] &&
    outer[2] >= inner[2] &&
    outer[3] >= inner[3]
  );
}
export function paddedBounds(b: Bounds): Bounds {
  const x = (b[2] - b[0]) * 0.3,
    y = (b[3] - b[1]) * 0.3;
  return [
    Math.max(-180, b[0] - x),
    Math.max(-90, b[1] - y),
    Math.min(180, b[2] + x),
    Math.min(90, b[3] + y),
  ];
}
