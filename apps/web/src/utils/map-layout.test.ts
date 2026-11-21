import {describe,it,expect} from 'vitest';
import {bookingMapPadding,detailMapOffset} from './map-layout';
describe('route framing around map overlays',()=>{
 it('reserves the actual mobile sheet height and keeps usable space for endpoints',()=>{
  const p=bookingMapPadding(390,844,{top:364,right:378,bottom:828},132);
  expect(p.bottom).toBe(512);expect(844-p.top-p.bottom).toBeGreaterThanOrEqual(96);
 });
 it('leaves more map visible when a short panel replaces a full-height drawer',()=>{
  expect(bookingMapPadding(390,844,{top:580,right:378,bottom:828},132).bottom).toBe(296);
 });
 it('keeps desktop points to the right of the panel and handles short screens',()=>{
  const p=bookingMapPadding(1280,720,{top:144,right:400,bottom:696},140);expect(p.left).toBeGreaterThanOrEqual(480);
  const short=bookingMapPadding(390,568,{top:240,right:378,bottom:552},184);expect(568-short.top-short.bottom).toBeGreaterThanOrEqual(96);
 });
});

it('places service details above the mobile sheet and beside the desktop drawer',()=>{
 const mobile=detailMapOffset(390,844,{top:364,right:378,bottom:828},184);
 expect(422+mobile[1]).toBeGreaterThan(184);expect(422+mobile[1]).toBeLessThan(364);expect(mobile[0]).toBe(0);
 const desktop=detailMapOffset(1280,720,{top:144,right:400,bottom:696},140);expect(640+desktop[0]).toBeGreaterThan(400);
});

it('keeps routes above an expanded navigation dock on desktop',()=>{
 const padding=bookingMapPadding(1625,900,null,128,640);
 expect(padding.bottom).toBe(284);expect(padding.top+padding.bottom).toBeLessThan(900);
});
it('bounds navigation-dock padding on a short phone viewport',()=>{
 const padding=bookingMapPadding(390,600,null,170,200);
 expect(padding.bottom).toBeLessThanOrEqual(600-padding.top-96);
});
