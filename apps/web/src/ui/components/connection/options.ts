export const languages = [{value:'vi',label:'Tiếng Việt'},{value:'en',label:'English'},{value:'zh',label:'中文'},{value:'ko',label:'한국어'},{value:'ja',label:'日本語'},{value:'fr',label:'Français'},{value:'ru',label:'Русский'},{value:'th',label:'ไทย'},{value:'de',label:'Deutsch'},{value:'es',label:'Español'}]
export const days = ['Thứ Hai','Thứ Ba','Thứ Tư','Thứ Năm','Thứ Sáu','Thứ Bảy','Chủ nhật']
export const vehicles = [{value:'motorbike',label:'Xe máy'},{value:'car',label:'Ô tô'},{value:'taxi',label:'Taxi'},{value:'van',label:'Xe nhiều chỗ'},{value:'bicycle',label:'Xe đạp'},{value:'bus',label:'Xe buýt / Xe khách'},{value:'electric',label:'Xe điện'},{value:'cyclo',label:'Xích lô'},{value:'boat',label:'Tàu / Thuyền'},{value:'truck',label:'Xe tải'},{value:'other',label:'Khác'}]
export function upgradeDetails(value:Record<string,any>,group:'food'|'transport') {
  if(value.schemaVersion===2) return {...value,group}
  const notes=[value.notes,value.hours ? `Giờ phục vụ trước đây: ${value.hours}`:'',group==='food' && (value.priceFrom!=null || value.priceTo!=null) ? `Giá tham khảo trước đây: ${value.priceFrom??'—'}${value.priceTo!=null?'–'+value.priceTo:''} đ / ${value.priceUnit||'phần'}`:''].filter(Boolean).join('\n')
  const known=languages.filter(l=>(value.languages||[]).includes(l.value)||(value.languages||[]).includes(l.label)).map(l=>l.value)
  const unknown=(value.languages||[]).filter((x:string)=>!languages.some(l=>l.value===x||l.label===x))
  const out:Record<string,any>={schemaVersion:2,group,languages:known,notes:[notes,unknown.length?'Ngôn ngữ khác đã đăng ký: '+unknown.join(', '):''].filter(Boolean).join('\n')}
  if(group==='food'){out.menu=value.highlights?(String(value.highlights).match(/[\s\S]{1,500}/g)||[]).map((description,index)=>({name:index?'Thông tin món đã đăng ký (tiếp)':'Món / thức uống nổi bật',description})):[];out.diningOptions=value.diningOptions||[]}
  else for(const k of ['vehicle','seats','serviceArea','priceFrom','priceTo','priceUnit'])if(value[k]!==undefined)out[k]=value[k]
  return out
}
