export interface DeliveryEstimate {distanceMeters:number;durationSeconds:number;priceFrom?:number;priceTo?:number;currency:'VND';priceUnit?:string;rateFrom?:number;rateTo?:number}
export function deliveryEstimate(distanceMeters:number,durationSeconds:number,price:Record<string,unknown>|undefined):DeliveryEstimate{
 const result:DeliveryEstimate={distanceMeters,durationSeconds,currency:'VND'}
 const base=price?.deliveryBasePrice,km=price?.deliveryBaseDistanceKm,extra=price?.deliveryExtraPricePerKm
 if(typeof base==='number'&&typeof km==='number'&&typeof extra==='number'&&[base,km,extra].every(Number.isFinite)&&base>=0&&km>0&&extra>=0){const total=Math.round(base+Math.max(0,distanceMeters/1000-km)*extra);return {...result,priceFrom:total,priceTo:total}}
 const from=price?.priceFrom,to=price?.priceTo??from,unit=String(price?.priceUnit||'').trim().toLowerCase()
 if(typeof from!=='number'||typeof to!=='number'||!Number.isFinite(from)||!Number.isFinite(to)||from<0||to<from)return result
 const factor=unit==='km'?distanceMeters/1000:['chuyến','trip'].includes(unit)?1:null
 if(factor===null)return result
 return {...result,priceFrom:Math.ceil(from*factor/1000)*1000,priceTo:Math.ceil(to*factor/1000)*1000,priceUnit:unit,rateFrom:from,rateTo:to}
}
export function deliveryPrice(e?:Partial<DeliveryEstimate>|null){if(e?.priceFrom==null)return 'Chưa có giá tham khảo';const money=(n:number)=>n.toLocaleString('vi-VN')+'đ';return e.priceTo!=null&&e.priceTo!==e.priceFrom?money(e.priceFrom)+' – '+money(e.priceTo):money(e.priceFrom)}
export function deliveryTariff(price?:Record<string,unknown>){
 const base=price?.deliveryBasePrice,km=price?.deliveryBaseDistanceKm,extra=price?.deliveryExtraPricePerKm
 if(typeof base!=='number'||typeof km!=='number'||typeof extra!=='number'||![base,km,extra].every(Number.isFinite)||base<0||km<=0||extra<0)return ''
 return `${base.toLocaleString('vi-VN')}đ / ${km.toLocaleString('vi-VN')} km đầu · ${extra.toLocaleString('vi-VN')}đ/km tiếp theo`
}
