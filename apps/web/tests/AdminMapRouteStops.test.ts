import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { h } from "vue";
import { renderer, node, all, text, flush } from "./helpers/renderer";

const reverseMock = vi.hoisted(() => ({
  reverseAdminMapAddress: vi.fn(async () => "Đường 30 Tháng 4, Ninh Kiều"),
}));

vi.mock("../../admin/src/utils/reverse-address", () => reverseMock);
vi.mock("../../admin/src/ui/components/ServiceRoutePreview.vue", () => ({
  default: { render: () => null },
}));

import {
  routeMarkers,
  servingRoute,
  stopsForPoints,
} from "../../admin/src/utils/service-route-stops";
import AdminRouteStopDetails from "../../admin/src/ui/components/AdminRouteStopDetails.vue";
import AdminConnectionFacts from "../../admin/src/ui/components/ConnectionFacts.vue";

let app: ReturnType<typeof renderer.createApp> | undefined;

beforeEach(() => {
  reverseMock.reverseAdminMapAddress.mockClear();
  vi.stubGlobal("Document", class {});
  vi.stubGlobal("ShadowRoot", class {});
  vi.stubGlobal("document", { activeElement: null });
});

afterEach(() => {
  app?.unmount();
  app = undefined;
  vi.unstubAllGlobals();
});

const sampleDetails = {
  schemaVersion: 2,
  group: "transport",
  movementPattern: "line",
  serviceAreaMode: "route",
  vehicleType: "bus",
  vehicle: "Xe buýt 14",
  serviceRoute: {
    vehicle: "car",
    distanceMeters: 4200,
    waypoints: [
      [105.771, 10.025],
      [105.782, 10.034],
      [105.793, 10.045],
    ],
    geometry: {
      type: "LineString",
      coordinates: [
        [105.771, 10.025],
        [105.782, 10.034],
        [105.793, 10.045],
      ],
    },
    stops: [
      {
        id: "stop-1",
        waypointId: "wp-0",
        waypointIndex: 0,
        label: "Bến Ninh Kiều",
        description: "Đón khách cổng công viên",
        activities: ["pickup"],
        dwellSeconds: 45,
        imageUrls: ["/uploads/stop-1.jpg"],
      },
      {
        id: "stop-2",
        waypointId: "wp-2",
        waypointIndex: 2,
        label: "Đại học Cần Thơ",
        description: "Trả khách cổng B",
        activities: ["dropoff", "rest"],
        dwellSeconds: 30,
        imageUrls: [],
      },
    ],
  },
};

it("normalizes line route stops and itinerary endpoints while filtering invalid data", () => {
  const normalized = servingRoute(sampleDetails);
  expect(normalized).not.toBeNull();
  expect(normalized?.distanceMeters).toBe(4200);
  expect(normalized?.vehicle).toBe("car");
  expect(normalized?.stops).toHaveLength(2);

  const lineMarkers = routeMarkers(normalized!, normalized!.movementPattern);
  expect(lineMarkers).toHaveLength(2);
  expect(lineMarkers[0]).toMatchObject({
    waypointIndex: 0,
    number: "1",
    label: "Bến Ninh Kiều",
    description: "Đón khách cổng công viên",
    activities: ["pickup"],
    dwellSeconds: 45,
    imageUrls: ["/uploads/stop-1.jpg"],
  });
  expect(lineMarkers[1]).toMatchObject({
    waypointIndex: 2,
    number: "2",
    label: "Đại học Cần Thơ",
    activities: ["dropoff", "rest"],
    dwellSeconds: 30,
  });

  const itineraryMarkers = routeMarkers(
    {
      waypoints: [
        [105.77, 10.02],
        [105.78, 10.03],
        [105.79, 10.04],
      ],
    },
    "itinerary",
  );
  expect(itineraryMarkers.map((m) => [m.number, m.label, m.waypointIndex])).toEqual([
    ["A", "Xuất phát", 0],
    ["B", "Kết thúc", 2],
  ]);

  expect(
    stopsForPoints(
      [
        { waypointIndex: -1, label: "Invalid" },
        { waypointIndex: 3, label: "Out of range" },
        { waypointIndex: 1, label: "Valid" },
      ],
      3,
    ),
  ).toEqual([{ waypointIndex: 1, label: "Valid" }]);

  expect(
    servingRoute({
      ...sampleDetails,
      serviceRoute: {
        ...sampleDetails.serviceRoute,
        geometry: { type: "LineString", coordinates: [[105.77, 10.02]] },
      },
    }),
  ).toBeNull();
});

it("renders collapsed route stop list in ConnectionFacts and emits select-stop when choosing a stop", async () => {
  const onSelectStop = vi.fn();
  const root = node("root");
  app = renderer.createApp({
    render: () =>
      h(AdminConnectionFacts, {
        details: sampleDetails,
        showRoutePreview: false,
        grouped: true,
        activeStopIndex: 2,
        onSelectStop,
      }),
  });
  app.mount(root);
  await flush();

  const renderedText = text(root);
  expect(renderedText).toContain("3 điểm định hướng");
  expect(renderedText).toContain("4,2 km");
  expect(renderedText).toContain("2 trạm");
  expect(renderedText).toContain("Điểm dừng và điểm đón");

  const toggleBtn = all(root).find(
    (n) =>
      n.type === "button" &&
      String(n.props.class ?? "").includes("admin-stop-toggle"),
  )!;
  expect(toggleBtn.props["aria-expanded"]).toBe(false);

  toggleBtn.props.onClick();
  await flush();
  expect(toggleBtn.props["aria-expanded"]).toBe(true);

  const stopButtons = all(root).filter(
    (n) =>
      n.type === "button" &&
      String(n.props.class ?? "").includes("admin-stop-item-btn"),
  );
  expect(stopButtons).toHaveLength(2);
  expect(text(stopButtons[0]!)).toContain("Bến Ninh Kiều");
  expect(text(stopButtons[1]!)).toContain("Đại học Cần Thơ");
  expect(stopButtons[1]!.props["aria-pressed"]).toBe(true);

  stopButtons[0]!.props.onClick();
  await flush();
  expect(onSelectStop).toHaveBeenCalledWith(0);
});

it("resolves stop addresses when expanding AdminRouteStopDetails with window available", async () => {
  vi.stubGlobal("window", {});
  const onSelectStop = vi.fn();
  const root = node("root");
  app = renderer.createApp({
    render: () =>
      h(AdminRouteStopDetails, {
        route: sampleDetails.serviceRoute,
        onSelectStop,
      }),
  });
  app.mount(root);
  await flush();

  const toggleBtn = all(root).find(
    (n) =>
      n.type === "button" &&
      String(n.props.class ?? "").includes("admin-stop-toggle"),
  )!;
  toggleBtn.props.onClick();
  await flush();

  expect(reverseMock.reverseAdminMapAddress).toHaveBeenCalled();
  expect(text(root)).toContain("Đường 30 Tháng 4, Ninh Kiều");
});
