import { BadRequestException } from '@nestjs/common';

/** Reviewed public profile data. Never grants booking/module permissions. */
export function validateConnectionDetails(value: unknown, categorySlug: string): Record<string, unknown> {
  if (value === undefined) return {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new BadRequestException('Thông tin kết nối phải là một đối tượng');
  }
  const input = value as Record<string, unknown>;
  if (input.schemaVersion === 2) return validateV2(input, categorySlug);
  if (!Object.keys(input).length) return {};
  const group = categorySlug === 'di-chuyen-van-tai' ? 'transport' : categorySlug === 'an-uong' ? 'food' : null;
  if (!group || input.group !== group || input.schemaVersion !== 1) {
    throw new BadRequestException('Thông tin kết nối không phù hợp loại dịch vụ');
  }
  const common = ['schemaVersion','group','languages','hours','priceFrom','priceTo','priceUnit','notes'];
  const allowed = new Set([...common, ...(group === 'transport' ? ['vehicle','seats','serviceArea'] : ['highlights','diningOptions'])]);
  if (Object.keys(input).some(k => !allowed.has(k))) throw new BadRequestException('Có trường cấu hình không được hỗ trợ');
  const out: Record<string, unknown> = { schemaVersion: 1, group };
  for (const key of ['hours','priceUnit','notes','vehicle','serviceArea','highlights']) {
    if (input[key] === undefined || input[key] === '') continue;
    if (typeof input[key] !== 'string' || (input[key] as string).length > (key === 'notes' || key === 'highlights' ? 1000 : 200)) {
      throw new BadRequestException(`Thông tin ${key} không hợp lệ hoặc quá dài`);
    }
    out[key] = (input[key] as string).trim();
  }
  for (const key of ['priceFrom','priceTo','seats']) {
    if (input[key] === undefined) continue;
    const v = input[key];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < (key === 'seats' ? 1 : 0) || v > (key === 'seats' ? 60 : 1_000_000_000) || (key === 'seats' && !Number.isInteger(v))) {
      throw new BadRequestException(`Giá trị ${key} không hợp lệ`);
    }
    out[key] = v;
  }
  if (typeof out.priceFrom === 'number' && typeof out.priceTo === 'number' && out.priceTo < out.priceFrom) throw new BadRequestException('Giá tối đa phải lớn hơn hoặc bằng giá tối thiểu');
  if ((out.priceFrom !== undefined || out.priceTo !== undefined) && !out.priceUnit) throw new BadRequestException('Cần đơn vị cho giá tham khảo');
  for (const key of ['languages','diningOptions']) {
    if (input[key] === undefined) continue;
    const a = input[key];
    if (!Array.isArray(a) || a.length > 8 || a.some(v => typeof v !== 'string' || !v.trim() || v.length > 60)) throw new BadRequestException(`Danh sách ${key} không hợp lệ`);
    if (key === 'diningOptions' && a.some(v => !['eat_in','takeaway'].includes(v))) throw new BadRequestException('Hình thức phục vụ ăn uống không hợp lệ');
    out[key] = [...new Set(a.map(v => v.trim()))];
  }
  return out;
}


const LANGUAGE_CODES = ['vi','en','zh','ko','ja','fr','ru','th','de','es'];
function validateV2(input: Record<string, unknown>, categorySlug: string): Record<string, unknown> {
  const fail = (message: string): never => { throw new BadRequestException(message); };
  const group = categorySlug === 'an-uong' ? 'food' : categorySlug === 'di-chuyen-van-tai' ? 'transport' : null;
  if (!group || input.group !== group) fail('Cấu hình không phù hợp danh mục');
  const allowed = ['schemaVersion','group','schedule','languages','notes',...(group==='food'?['menu','diningOptions']:['vehicleType','vehicle','seats','serviceArea','priceFrom','priceTo','priceUnit'])];
  if (Object.keys(input).some(k=>!allowed.includes(k))) fail('Có trường cấu hình không được hỗ trợ');
  const out: Record<string, any> = {schemaVersion:2,group};
  function text(value:unknown,max:number,label:string) {
    if(typeof value!=='string'||value.length>max) return fail(label+' không hợp lệ');
    return value.trim();
  }
  if(input.notes!==undefined) out.notes=text(input.notes,1000,'Lưu ý');
  if(input.languages!==undefined){
    if(!Array.isArray(input.languages)||input.languages.length>10||input.languages.some(x=>!LANGUAGE_CODES.includes(x))) fail('Ngôn ngữ không hợp lệ');
    out.languages=[...new Set(input.languages as string[])];
  }
  if(input.schedule!==undefined){
    const v=input.schedule as any;
    if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!['days','opensAt','closesAt'].includes(k))) fail('Lịch phục vụ không hợp lệ');
    if(!Array.isArray(v.days)||!v.days.length||v.days.length>7||v.days.some((n:unknown)=>!Number.isInteger(n)||Number(n)<1||Number(n)>7)||new Set(v.days).size!==v.days.length) fail('Chọn ngày hoạt động hợp lệ');
    const time=/^([01]\d|2[0-3]):[0-5]\d$/;
    if(typeof v.opensAt!=='string'||typeof v.closesAt!=='string'||!time.test(v.opensAt)||!time.test(v.closesAt)||v.opensAt===v.closesAt) fail('Chọn giờ mở và đóng cửa khác nhau');
    out.schedule={days:[...v.days].sort((a,b)=>a-b),opensAt:v.opensAt,closesAt:v.closesAt};
  }
  if(group==='food'){
    if(input.diningOptions!==undefined){
      if(!Array.isArray(input.diningOptions)||input.diningOptions.length>2||input.diningOptions.some(x=>!['eat_in','takeaway'].includes(x))) fail('Hình thức phục vụ không hợp lệ');
      out.diningOptions=[...new Set(input.diningOptions as string[])];
    }
    if(input.menu!==undefined){
      if(!Array.isArray(input.menu)||input.menu.length>50) fail('Thực đơn tối đa 50 món');
      out.menu=(input.menu as unknown[]).map((v:any)=>{
        if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!['name','price','imageUrl','description'].includes(k))) fail('Món ăn không hợp lệ');
        const item:Record<string,unknown>={name:text(v.name,120,'Tên món')};
        if(!item.name) fail('Nhập tên món');
        if(v.price!==undefined){if(typeof v.price!=='number'||!Number.isFinite(v.price)||v.price<0||v.price>1e9) fail('Giá món không hợp lệ');item.price=v.price;}
        if(v.description!==undefined)item.description=text(v.description,500,'Mô tả món');
        if(v.imageUrl){const url=text(v.imageUrl,2048,'Ảnh món');if(!/^\/uploads\/[\w./-]+$/.test(url)){try{const parsed=new URL(url);if(!['http:','https:'].includes(parsed.protocol)||!parsed.hostname||parsed.username||parsed.password)fail('Đường dẫn ảnh không hợp lệ');}catch{fail('Đường dẫn ảnh không hợp lệ');}}item.imageUrl=url;}
        return item;
      });
    }
  }else{
    const legacy=validateConnectionDetails({...Object.fromEntries(Object.entries(input).filter(([k])=>['vehicle','seats','serviceArea','priceFrom','priceTo','priceUnit'].includes(k))),schemaVersion:1,group},categorySlug);
    Object.assign(out,Object.fromEntries(Object.entries(legacy).filter(([k])=>!['schemaVersion','group'].includes(k))));
    if(input.vehicleType!==undefined){if(!['motorbike','car','taxi','van','bicycle','other'].includes(input.vehicleType as string))fail('Loại phương tiện không hợp lệ');out.vehicleType=input.vehicleType;}
  }
  return out;
}
