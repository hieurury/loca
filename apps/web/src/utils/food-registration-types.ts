const groups:Record<string,{label:string,description:string}>={
 'quan-com':{label:'Quán ăn',description:'Các món ăn như cơm, hủ tiếu, bún, phở, món chay…'},
 'quan-nhau-bbq':{label:'Quán nhậu',description:'Các món nhậu, lẩu, nướng và phục vụ tiệc tùng.'},
 'quan-cafe-tra-sua':{label:'Quán nước',description:'Cà phê, trà, nước ép và các loại thức uống.'},
 'tiem-banh-an-vat':{label:'Tiệm bánh & đồ ăn vặt',description:'Các loại bánh, món ăn nhẹ và đồ ăn vặt.'},
}
/** Registration choices only; do not rewrite stored service type IDs. */
export function foodRegistrationTypes(types:any[]){
 return Object.entries(groups).flatMap(([slug,copy])=>{const t=types.find(t=>t.slug===slug);return t?[{slug:t.slug,...copy,configModuleIds:[]}]:[]})
}
