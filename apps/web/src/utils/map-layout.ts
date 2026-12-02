export interface OverlayRect { top:number; right:number; bottom:number }
/** Keep route endpoints out of the map's visible overlays, including short panels. */
export function bookingMapPadding(width:number,height:number,panel?:OverlayRect|null,toolbarBottom=128,bottomOverlayTop?:number,rightSidebarLeft?:number) {
  const top=Math.min(Math.max(96,toolbarBottom+24),Math.max(24,height-160));
  const left=width>=768 ? Math.min((panel?.right ?? 400)+96,Math.max(32,width-256)) : 80;
  const hasRightSidebar=width>=768 && typeof rightSidebarLeft==='number' && Number.isFinite(rightSidebarLeft) && rightSidebarLeft<width;
  const right=hasRightSidebar
    ? Math.max(80,Math.min(width-rightSidebarLeft!+48,Math.max(80,width-left-160)))
    : 80;
  const panelBottom=width>=768 ? 64 : panel ? height-panel.top+32 : Number.isFinite(bottomOverlayTop)?24:height*.55+32;
  const desiredBottom=Math.max(panelBottom,Number.isFinite(bottomOverlayTop)?height-bottomOverlayTop!+24:0);
  const bottom=Math.max(24,Math.min(desiredBottom,height-top-96));
  return {top,bottom,left,right};
}
/** Place the selected service in the free map area beside a drawer, above a sheet, or left of the AI sidebar. */
export function detailMapOffset(width:number,height:number,panel?:OverlayRect|null,toolbarBottom=128,rightSidebarLeft?:number):[number,number] {
  const top=toolbarBottom+24;
  const bottom=width<768 && panel ? panel.top-24 : height-64;
  const centerY=Math.max(64,Math.min(height-64,(top+bottom)/2));
  const hasRightSidebar=width>=768 && typeof rightSidebarLeft==='number' && Number.isFinite(rightSidebarLeft) && rightSidebarLeft<width;
  const centerX=hasRightSidebar
    ? ((panel ? panel.right+32 : 48)+Math.min(width-80,rightSidebarLeft!-32))/2
    : width>=768 ? ((panel?.right ?? 400)+32+width-80)/2 : width/2;
  return [centerX-width/2,centerY-height/2];
}
