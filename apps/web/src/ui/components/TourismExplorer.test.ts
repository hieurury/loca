import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createRenderer, h, nextTick, ref, reactive } from "vue";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  push: vi.fn(),
}));

vi.mock("vue-router", () => ({
  useRouter: () => ({ push: mocks.push }),
}));
vi.mock("@/store/auth", () => ({
  useAuthStore: () => reactive({ isAuthenticated: true, user: { id: "u-1" } }),
}));
vi.mock("../../store/auth", () => ({
  useAuthStore: () => reactive({ isAuthenticated: true, user: { id: "u-1" } }),
}));
vi.mock("@/services/api", () => ({
  api: { get: mocks.get, post: mocks.post },
}));
vi.mock("../../services/api", () => ({
  api: { get: mocks.get, post: mocks.post },
}));
vi.mock("./MapCategorySelect.vue", () => ({
  default: { props: ["modelValue", "options", "placeholder"], setup: () => () => h("div") },
}));
vi.mock("./TourismPlaceDetail.vue", () => ({
  default: {
    props: ["place", "notice", "routeMessage"],
    setup: (props: any) => () => h("div", { class: "detail" }, props.place?.properties?.name || ""),
  },
}));

import TourismExplorer from "./TourismExplorer.vue";

type Host = {
  [key: string]: any;
  type: string;
  text: string;
  props: Record<string, any>;
  style: Record<string, any>;
  children: Host[];
  parent?: Host;
};

const node = (type: string, text = ""): Host => ({
  type,
  text,
  props: {},
  style: {},
  children: [],
  addEventListener() {},
  removeEventListener() {},
  focus() {},
  getRootNode() {
    return { activeElement: null };
  },
  tagName: type.toUpperCase(),
});

const renderer = createRenderer<Host, Host>({
  createElement: (type) => node(type),
  createText: (text) => node("text", text),
  createComment: (text) => node("comment", text),
  setText: (n, text) => {
    n.text = text;
  },
  setElementText: (n, text) => {
    n.text = text;
    n.children = [];
  },
  patchProp: (n, key, _old, value) => {
    n.props[key] = value;
  },
  insert: (n, parent, anchor) => {
    if (n.parent) {
      const i = n.parent.children.indexOf(n);
      if (i >= 0) n.parent.children.splice(i, 1);
    }
    n.parent = parent;
    const i = anchor ? parent.children.indexOf(anchor) : -1;
    if (i < 0) parent.children.push(n);
    else parent.children.splice(i, 0, n);
  },
  remove: (n) => {
    if (n.parent) {
      const i = n.parent.children.indexOf(n);
      if (i >= 0) n.parent.children.splice(i, 1);
    }
  },
  parentNode: (n) => n.parent ?? null,
  nextSibling: (n) => n.parent?.children[n.parent.children.indexOf(n) + 1] ?? null,
});

const flush = async () => {
  await Promise.resolve();
  await nextTick();
  await Promise.resolve();
};

function createFakeMap(options?: { styleLoaded?: boolean; hasStyle?: boolean }) {
  const sources = new Map<string, any>();
  const layers = new Map<string, any>();
  const images = new Map<string, any>();
  const layoutProperties = new Map<string, Record<string, any>>();
  const filters = new Map<string, any>();
  const flyTo = vi.fn();

  return {
    sources,
    layers,
    images,
    layoutProperties,
    filters,
    flyTo,
    isStyleLoaded: () => options?.styleLoaded ?? true,
    getStyle: () => ((options?.hasStyle ?? true) ? { layers: [] } : null),
    hasImage: (id: string) => images.has(id),
    addImage: (id: string, data: any) => images.set(id, data),
    getSource: (id: string) => sources.get(id),
    addSource: (id: string, def: any) => {
      const entry = {
        ...def,
        data: def.data,
        setData(nextData: any) {
          entry.data = nextData;
        },
      };
      sources.set(id, entry);
      return entry;
    },
    getLayer: (id: string) => layers.get(id),
    addLayer: (def: any) => {
      layers.set(def.id, def);
      layoutProperties.set(def.id, { ...(def.layout || {}) });
      if (def.filter) filters.set(def.id, def.filter);
    },
    setLayoutProperty: (id: string, prop: string, val: any) => {
      const current = layoutProperties.get(id) || {};
      current[prop] = val;
      layoutProperties.set(id, current);
    },
    setFilter: (id: string, filter: any) => {
      filters.set(id, filter);
    },
    on: vi.fn(),
    off: vi.fn(),
    once: vi.fn(),
    getZoom: () => 14,
    getCanvas: () => ({ style: { cursor: "" } }),
  };
}

const origDocument = (globalThis as any).document;
const origWindow = (globalThis as any).window;

describe("TourismExplorer targeted marker rendering", () => {
  beforeEach(() => {
    mocks.get.mockReset();
    mocks.post.mockReset();
    const fakeCtx = {
      fillStyle: "",
      strokeStyle: "",
      lineWidth: 1,
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      quadraticCurveTo: vi.fn(),
      closePath: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      getImageData: vi.fn(() => ({ width: 48, height: 58, data: new Uint8ClampedArray(4) })),
    };
    (globalThis as any).document = {
      createElement: () => ({ width: 0, height: 0, getContext: () => fakeCtx }),
      querySelectorAll: () => [],
    };
    (globalThis as any).window = { innerWidth: 1280, innerHeight: 800 };
  });

  afterEach(() => {
    (globalThis as any).document = origDocument;
    (globalThis as any).window = origWindow;
  });

  const benNinhKieu = {
    type: "Feature",
    id: "place-bnk",
    geometry: { type: "Point", coordinates: [105.7875, 10.0329] },
    properties: { name: "Bến Ninh Kiều" },
  };
  const nearbyPlace = {
    type: "Feature",
    id: "place-near",
    geometry: { type: "Point", coordinates: [105.7876, 10.033] },
    properties: { name: "Công viên Ninh Kiều" },
  };

  function setupApi() {
    mocks.get.mockImplementation(async (url: string) => {
      if (url === "/tourism/categories") return [];
      if (url === "/tourism/places") {
        return { type: "FeatureCollection", features: [benNinhKieu, nearbyPlace] };
      }
      if (url === "/tourism/places/place-bnk") return benNinhKieu;
      return null;
    });
  }

  it("renders targeted marker on unclustered tourism-selected source and toggles layer visibility on openPlace and clearSelection", async () => {
    setupApi();
    const map = createFakeMap();
    const explorerRef = ref<any>(null);
    const root = node("root");
    const app = renderer.createApp({
      setup: () => () =>
        h(TourismExplorer, {
          ref: explorerRef,
          map,
          mapApi: null,
          active: true,
          suppressMarkers: false,
          showFilters: true,
          compactFilters: false,
          filterHost: null,
          searchKeyword: "",
          userLocation: [105.7688, 10.0306],
          radarRadiusKm: 10,
        }),
    });
    app.mount(root);
    await flush();

    await explorerRef.value.openPlace("place-bnk");
    await flush();

    const selectedSource = map.sources.get("tourism-selected");
    expect(selectedSource).toBeDefined();
    expect(selectedSource.cluster).toBeUndefined();
    expect(selectedSource.data.features).toHaveLength(1);
    expect(selectedSource.data.features[0].properties.place_id).toBe("place-bnk");
    expect(selectedSource.data.features[0].properties.name).toBe("Bến Ninh Kiều");

    expect(map.layoutProperties.get("tourism-selected-marker")?.visibility).toBe("visible");
    expect(map.layoutProperties.get("tourism-clusters")?.visibility).toBe("none");
    expect(map.layoutProperties.get("tourism-landmarks")?.visibility).toBe("none");
    expect(map.flyTo).toHaveBeenCalledWith(
      expect.objectContaining({
        center: [105.7875, 10.0329],
        zoom: 15,
      }),
    );

    explorerRef.value.clearSelection();
    await flush();

    expect(map.sources.get("tourism-selected").data.features).toEqual([]);
    expect(map.layoutProperties.get("tourism-selected-marker")?.visibility).toBe("none");
    expect(map.layoutProperties.get("tourism-clusters")?.visibility).toBe("visible");
    expect(map.layoutProperties.get("tourism-landmarks")?.visibility).toBe("visible");

    app.unmount();
  });

  it("installs tourism-selected source and marker layer even when isStyleLoaded() is false during tile streaming", async () => {
    setupApi();
    const map = createFakeMap({ styleLoaded: false, hasStyle: true });
    const explorerRef = ref<any>(null);
    const root = node("root");
    const app = renderer.createApp({
      setup: () => () =>
        h(TourismExplorer, {
          ref: explorerRef,
          map,
          mapApi: null,
          active: true,
          suppressMarkers: false,
          showFilters: true,
          compactFilters: false,
          filterHost: null,
          searchKeyword: "",
          userLocation: [105.7688, 10.0306],
          radarRadiusKm: 10,
        }),
    });
    app.mount(root);
    await flush();

    await explorerRef.value.openPlace("place-bnk");
    await flush();

    expect(map.sources.get("tourism-selected")?.data?.features).toHaveLength(1);
    expect(map.layers.get("tourism-selected-marker")).toBeDefined();
    expect(map.layoutProperties.get("tourism-selected-marker")?.visibility).toBe("visible");

    app.unmount();
  });
});
