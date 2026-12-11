import { describe, expect, it } from "vitest";
import { connectionNotice, connectionNoticeState } from "./connection-notices";
import type { LocalConnection } from "../../../../packages/connections/src/model";
const base: LocalConnection = {
  id: "session",
  kind: "PREORDER",
  customerId: "customer",
  providerId: "provider",
  serviceId: "shop",
  status: "ACCEPTED",
  version: 2,
  createdAt: "",
  updatedAt: "",
  details: {},
  offers: [],
};
describe("Meaningful in-app connection notifications", () => {
  it("reports a new READY transition but does not repeat it for later private messages", () => {
    const ready = { ...base, status: "READY", version: 3 };
    expect(
      connectionNotice(ready, "customer", connectionNoticeState(base)),
    ).toContain("chuẩn bị xong");
    expect(
      connectionNotice(
        { ...ready, version: 4 },
        "customer",
        connectionNoticeState(ready),
      ),
    ).toBe("");
  });
  it("does not repeat acceptance after an unrelated version update", () => {
    expect(
      connectionNotice(
        { ...base, version: 3 },
        "customer",
        connectionNoticeState(base),
      ),
    ).toBe("");
    expect(
      connectionNotice(
        { ...base, kind: "COLLECTION", version: 3 },
        "provider",
        connectionNoticeState(base),
      ),
    ).toBe("");
  });
  it("notifies only newly pending offers and ignores messages or withdrawals", () => {
    const request: LocalConnection = {
      ...base,
      kind: "COLLECTION",
      providerId: null,
      status: "PENDING",
      offers: [
        {
          id: "one",
          serviceId: "courier",
          providerId: "courier-owner",
          terms: "",
          status: "PENDING",
        },
      ],
    };
    const known = connectionNoticeState(request);
    expect(connectionNotice(request, "customer", known)).toBe("");
    expect(
      connectionNotice(
        {
          ...request,
          offers: [{ ...request.offers[0]!, status: "WITHDRAWN" }],
        },
        "customer",
        known,
      ),
    ).toBe("");
    expect(
      connectionNotice(
        {
          ...request,
          offers: [...request.offers, { ...request.offers[0]!, id: "two" }],
        },
        "customer",
        known,
      ),
    ).toContain("đề nghị");
  });
  it("does not expose a notification to an unrelated actor", () => {
    expect(connectionNotice({ ...base, status: "READY" }, "outsider")).toBe("");
    expect(
      connectionNotice({ ...base, status: "PENDING" }, "provider"),
    ).toContain("yêu cầu mới");
  });
  it("notifies provider when customer confirms preorder pickup or preorder auto-completes (KT48)", () => {
    const ready: LocalConnection = { ...base, status: "READY", version: 3, details: {} };
    const received: LocalConnection = {
      ...ready,
      version: 4,
      details: { receivedAt: "2026-12-08T10:00:00.000Z", completionMethod: "CUSTOMER" },
    };
    expect(
      connectionNotice(received, "provider", connectionNoticeState(ready)),
    ).toContain("xác nhận nhận món");
    // Should not repeat on subsequent version bump once receivedAt was already seen
    expect(
      connectionNotice({ ...received, version: 5 }, "provider", connectionNoticeState(received)),
    ).toBe("");
    const autoCompleted: LocalConnection = {
      ...ready,
      status: "COMPLETED",
      version: 4,
      details: { receivedAt: "2026-12-11T10:00:00.000Z", completionMethod: "AUTO" },
    };
    expect(
      connectionNotice(autoCompleted, "provider", connectionNoticeState(ready)),
    ).toContain("tự động hoàn tất");
  });
  it("distinguishes expired preorder from customer cancellation for both parties (KT48)", () => {
    const pending: LocalConnection = { ...base, status: "PENDING", version: 1 };
    const expired: LocalConnection = {
      ...pending,
      status: "CANCELLED",
      version: 2,
      expiredAt: "2026-12-08T10:05:00.000Z",
    };
    expect(
      connectionNotice(expired, "provider", connectionNoticeState(pending)),
    ).toContain("hết hạn");
    expect(
      connectionNotice(expired, "customer", connectionNoticeState(pending)),
    ).toContain("hết hạn");
    const manualCancel: LocalConnection = { ...pending, status: "CANCELLED", version: 2 };
    expect(
      connectionNotice(manualCancel, "provider", connectionNoticeState(pending)),
    ).toContain("Khách đã hủy");
  });
});
