import { API_BASE_URL } from "../services/api";
export interface MenuDish {
  name: string;
  description?: string;
  imageUrl?: string;
  price?: number;
  quantity?: number;
}
export function menuDishes(value: unknown): MenuDish[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (v): v is Record<string, unknown> =>
        !!v &&
        typeof v === "object" &&
        typeof (v as any).name === "string" &&
        !!(v as any).name.trim(),
    )
    .map((v) => ({
      name: String(v.name),
      ...(typeof v.description === "string"
        ? { description: v.description }
        : {}),
      ...(typeof v.imageUrl === "string" ? { imageUrl: v.imageUrl } : {}),
      ...(typeof v.price === "number" && Number.isFinite(v.price)
        ? { price: v.price }
        : {}),
    }));
}
export function dishImage(value: unknown) {
  if (
    typeof value !== "string" ||
    !(/^https?:\/\//i.test(value) || /^\/uploads\//.test(value))
  )
    return undefined;
  try {
    return new URL(value, API_BASE_URL).href;
  } catch {
    return undefined;
  }
}
export function requestDishes(
  items: { name: string; quantity: number }[],
  menu: MenuDish[],
): MenuDish[] {
  return items.map((i) => ({
    ...menu.find((m) => m.name === i.name),
    name: i.name,
    quantity: i.quantity,
  }));
}
export function isOngoingPreorder(status: string) {
  return ["PENDING", "ACCEPTED"].includes(status);
}
