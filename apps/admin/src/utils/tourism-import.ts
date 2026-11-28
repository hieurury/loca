export function parseCSV(input: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false, closed = false;
  const finishCell = () => { row.push(cell); cell = ''; closed = false; };
  const finishRow = () => { finishCell(); if (row.some(value => value.trim())) rows.push(row); row = []; };
  input = input.replace(/^\uFEFF/, '');
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (quoted) {
      if (c === '"' && input[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') { quoted = false; closed = true; }
      else cell += c;
    } else if (c === ',') finishCell();
    else if (c === '\n' || c === '\r') { if (c === '\r' && input[i + 1] === '\n') i++; finishRow(); }
    else if (c === '"') {
      if (cell || closed) throw new Error('Dấu nháy CSV phải bao trọn một ô.');
      quoted = true;
    } else {
      if (closed) { if (c === ' ' || c === '\t') continue; throw new Error('Có nội dung sau dấu nháy đóng CSV.'); }
      cell += c;
    }
  }
  if (quoted) throw new Error('File CSV có dấu nháy chưa đóng.');
  finishRow();
  const headers = rows.shift()?.map(value => value.trim()) ?? [];
  if (!headers.length || headers.some(value => !value) || new Set(headers).size !== headers.length) throw new Error('Tên cột trống hoặc bị trùng.');
  return rows.map((values, index) => {
    if (values.length > headers.length) throw new Error(`Dòng ${index + 2} có nhiều ô hơn số cột.`);
    return Object.fromEntries(headers.map((header, i) => [header, values[i] ?? '']));
  });
}
async function xlsx(file:File):Promise<Record<string,string>[]> {
 const buffer=await file.arrayBuffer(),v=new DataView(buffer),bytes=new Uint8Array(buffer);let end=-1
 for(let p=buffer.byteLength-22;p>=Math.max(0,buffer.byteLength-65557);p--)if(v.getUint32(p,true)===0x06054b50){end=p;break}
 if(end<0)throw new Error('File XLSX không hợp lệ.');const entries=v.getUint16(end+10,true);let offset=v.getUint32(end+16,true);const decoder=new TextDecoder();const files=new Map<string,{method:number;size:number;start:number}>()
 for(let i=0;i<entries;i++){if(v.getUint32(offset,true)!==0x02014b50)throw new Error('Cấu trúc XLSX không hợp lệ');const nameLen=v.getUint16(offset+28,true),extraLen=v.getUint16(offset+30,true),comment=v.getUint16(offset+32,true),local=v.getUint32(offset+42,true);const name=decoder.decode(bytes.slice(offset+46,offset+46+nameLen));const size=v.getUint32(offset+20,true),expanded=v.getUint32(offset+24,true);if(expanded>15_000_000)throw new Error('Nội dung bảng tính quá lớn.');files.set(name,{method:v.getUint16(offset+10,true),size,start:local+30+v.getUint16(local+26,true)+v.getUint16(local+28,true)});offset+=46+nameLen+extraLen+comment}
 async function xml(name:string){const f=files.get(name);if(!f)return null;let data=bytes.slice(f.start,f.start+f.size);if(f.method===8){const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));const reader=stream.getReader();const chunks:Uint8Array[]=[];let total=0;while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>15_000_000){await reader.cancel();throw new Error('Nội dung bảng tính quá lớn.')}chunks.push(value)}data=new Uint8Array(total);let at=0;for(const c of chunks){data.set(c,at);at+=c.length}}else if(f.method!==0)throw new Error('Kiểu nén XLSX chưa được hỗ trợ.');const text=decoder.decode(data);if(/<!DOCTYPE/i.test(text))throw new Error('XML không an toàn');const d=new DOMParser().parseFromString(text,'application/xml');if(d.querySelector('parsererror'))throw new Error('Nội dung bảng tính lỗi.');return d}
 const shared=await xml('xl/sharedStrings.xml');const strings=Array.from(shared?.getElementsByTagName('si')||[]).map(el=>Array.from(el.getElementsByTagName('t')).map(t=>t.textContent).join(''))
 const first=Array.from(files.keys()).filter(p=>/^xl\/worksheets\/sheet\d+\.xml$/.test(p)).sort()[0];if(!first)throw new Error('Bảng tính không có trang dữ liệu.');const sheet=await xml(first);const grid=Array.from(sheet?.getElementsByTagName('row')||[]).map(row=>{const values:string[]=[];for(const c of Array.from(row.getElementsByTagName('c'))){const letters=(c.getAttribute('r')||'A').replace(/\d/g,'');let index=0;for(const ch of letters)index=index*26+ch.charCodeAt(0)-64;const value=c.getElementsByTagName('v')[0]?.textContent||c.getElementsByTagName('t')[0]?.textContent||'';values[index-1]=c.getAttribute('t')==='s'?(strings[Number(value)]||''):value}return values})
 const header=grid.shift()||[];return grid.filter(r=>r.some(Boolean)).map(r=>Object.fromEntries(header.map((h,i)=>[h||'Cột '+(i+1),r[i]||''])))
}
export async function readTourismFile(file:File):Promise<Record<string,any>[]> {
 if(file.size>5_000_000)throw new Error('Chọn tệp tối đa 5 MB.');const extension=file.name.split('.').pop()?.toLowerCase()
 if(extension==='xlsx')return xlsx(file)
 const text=await file.text();if(extension==='csv')return parseCSV(text)
 const data=JSON.parse(text);if(data && data.type==='FeatureCollection') {
 if(!Array.isArray(data.features))throw new Error('GeoJSON cần danh sách features hợp lệ.');
 return data.features.map((f:any)=>{
  if(!f || typeof f!=='object' || Array.isArray(f))throw new Error('Địa điểm GeoJSON không hợp lệ.');
  return {...f.properties,id:f.id,longitude:f.geometry?.type==='Point'?f.geometry.coordinates?.[0]:'',latitude:f.geometry?.type==='Point'?f.geometry.coordinates?.[1]:''};
 });
 }
 if(Array.isArray(data))return data.map(r=>{if(!r || typeof r!=='object' || Array.isArray(r))throw new Error('Mỗi dòng JSON cần là một đối tượng.');return r.profile?{...r.profile,id:r.id,longitude:r.profile.location?.coordinates?.[0],latitude:r.profile.location?.coordinates?.[1]}:r})
 throw new Error('Tệp cần là CSV, XLSX, danh sách JSON hoặc GeoJSON FeatureCollection.')
}

/** Coerce Vue `<input type="number">` numeric or string coordinate inputs into a valid WGS84 `[lng, lat]` pair. */
export function parseTourismCoordinate(lng: unknown, lat: unknown): [number, number] | null {
  const rawLng = String(lng ?? '').trim();
  const rawLat = String(lat ?? '').trim();
  if (!rawLng || !rawLat) return null;
  const a = Number(rawLng);
  const b = Number(rawLat);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  if (a < -180 || a > 180 || b < -90 || b > 90) return null;
  return [a, b];
}
