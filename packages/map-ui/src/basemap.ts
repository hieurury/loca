/** Hide provider POIs, while preserving roads, place labels and LOCA overlays. */
export function hideBasemapPois(map: {
  getStyle(): { layers?: { id: string; type?: string; 'source-layer'?: string }[] };
  setLayoutProperty(id: string, property: string, value: string): unknown;
}) {
  for (const layer of map.getStyle().layers ?? []) {
    if (layer.type === 'symbol' && /(^|[-_])poi(s)?($|[-_])/i.test(`${layer.id} ${layer['source-layer'] ?? ''}`.replaceAll(' ', '-'))) {
      map.setLayoutProperty(layer.id, 'visibility', 'none');
    }
  }
}
