export type Coordinate = [number, number];
export function distanceBetween(a: Coordinate, b: Coordinate): number {
  const rad = Math.PI / 180, dLat = (b[1]-a[1])*rad, dLng = (b[0]-a[0])*rad;
  const h = Math.sin(dLat/2)**2 + Math.cos(a[1]*rad)*Math.cos(b[1]*rad)*Math.sin(dLng/2)**2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0,1-h)));
}
export function bearingBetween(a: Coordinate, b: Coordinate): number {
  const rad=Math.PI/180, d=(b[0]-a[0])*rad;
  return (Math.atan2(Math.sin(d)*Math.cos(b[1]*rad),Math.cos(a[1]*rad)*Math.sin(b[1]*rad)-Math.sin(a[1]*rad)*Math.cos(b[1]*rad)*Math.cos(d))/rad+360)%360;
}
export function routeLength(points: Coordinate[]): number {
  return points.slice(1).reduce((sum,p,i)=>sum+distanceBetween(points[i]!,p),0);
}
export function pointAlongRoute(points: Coordinate[], meters: number) {
  if (!points.length) return null;
  let left=Math.max(0,meters);
  for(let i=1;i<points.length;i++) {
    const a=points[i-1]!, b=points[i]!, length=distanceBetween(a,b);
    if(left<length) {
      const f=length?left/length:0;
      const point:Coordinate=[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f];
      return {point,bearing:bearingBetween(a,b),remaining:[point,...points.slice(i)],arrived:false};
    }
    left-=length;
  }
  const last=points[points.length-1]!;
  return {point:last,bearing:points.length>1?bearingBetween(points[points.length-2]!,last):0,remaining:[last],arrived:true};
}
export function plainInstruction(value: unknown): string {
  return typeof value==='string' ? value.replace(/<[^>]*>/g,'').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').trim() : '';
}
export function formatTravelDistance(meters:number):string {
  return meters<1000?`${Math.round(meters)} m`:`${(meters/1000).toFixed(1)} km`;
}
