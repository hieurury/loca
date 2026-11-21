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
});
