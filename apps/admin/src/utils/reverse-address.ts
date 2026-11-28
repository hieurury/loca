import { adminApi, ApiError } from "../services/api";

let retryAfter = 0;
const limitedMessage =
  "Bản đồ đang giới hạn lượt tra địa chỉ. Đang chờ thử lại.";
const cache = new Map<string, Promise<string>>();

export function reverseAdminMapAddress(
  point: [number, number],
): Promise<string> {
  const key = `${point[0].toFixed(4)},${point[1].toFixed(4)}`;
  if (!cache.has(key)) {
    if (Date.now() < retryAfter) {
      return Promise.reject(new Error(limitedMessage));
    }
    const request = adminApi
      .get<{ address: string }>(
        `/geocode/reverse?lat=${point[1]}&lng=${point[0]}`,
        { adminPrefix: false },
      )
      .then((res) => {
        if (!res.address) throw new Error("Không tìm được địa chỉ");
        return res.address;
      })
      .catch((error: unknown) => {
        cache.delete(key);
        const statusCode =
          error instanceof ApiError
            ? error.statusCode
            : (error as { statusCode?: number } | null)?.statusCode;
        const message =
          error instanceof Error ? error.message : String(error ?? "");
        if (statusCode === 429 || message.includes("429")) {
          retryAfter = Date.now() + 60_000;
          throw new Error(limitedMessage);
        }
        throw error;
      });
    cache.set(key, request);
    if (cache.size > 100) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey !== undefined) cache.delete(oldestKey);
    }
  }
  return cache.get(key)!;
}
