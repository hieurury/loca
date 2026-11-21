import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const manifest=JSON.parse(readFileSync('docs/reviews/tourism-refactor-171/photos.json','utf8'));
const photos=manifest.photos.filter(p=>p.place_name!=='Bến Ninh Kiều'||p.local_path.includes('quay'));
const quote=s=>"'"+String(s).replaceAll("'","''")+"'";
let sql='BEGIN;\n';
for(const p of photos){const url='http://localhost:3000'+p.public_path;
 sql+=`INSERT INTO tourism_media(place_id,url,caption,credit,usage_rights,source_url,sort_order,is_cover,created_by) SELECT f.place_id,${quote(url)},${quote(p.place_name)},${quote(p.author)},${quote(p.license)},${quote(p.source_url)},0,NOT EXISTS(SELECT 1 FROM tourism_media a WHERE a.place_id=f.place_id AND a.is_cover),pl.updated_by FROM tourism_place_profiles f JOIN tourism_places pl ON pl.id=f.place_id WHERE f.name=${quote(p.place_name)} AND NOT EXISTS(SELECT 1 FROM tourism_media a WHERE a.place_id=f.place_id AND a.url=${quote(url)});\n`;
}
// Remove only the provenance prose inserted by this task; preserve user-authored visitor notes.
sql+=`UPDATE tourism_place_profiles SET visit_notes=NULL WHERE name IN (${photos.map(p=>quote(p.place_name)).join(',')}) AND visit_notes LIKE 'Thông tin tham khảo: https://csdl.vietnamtourism.gov.vn/%';\n`;
sql+="UPDATE tourism_places SET updated_at=GREATEST(date_trunc('milliseconds',clock_timestamp()),updated_at+interval '1 millisecond') WHERE id IN(SELECT place_id FROM tourism_place_profiles WHERE name IN ("+photos.map(p=>quote(p.place_name)).join(',')+"));\nCOMMIT;\nSELECT count(*) FROM tourism_media WHERE url LIKE '%/uploads/tourism/%';";
try{const result=execFileSync('docker',['exec','-i','loca-postgres','sh','-lc','exec psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At'],{input:sql,encoding:'utf8',stdio:['pipe','pipe','pipe']});console.log(result.trim());writeFileSync('docs/reviews/tourism-refactor-171/photo-receipt.json',JSON.stringify({at:new Date().toISOString(),places:photos.map(p=>p.place_name),publicPaths:photos.map(p=>p.public_path),provenanceRemovedFromVisitorNotes:true},null,2));}catch{throw new Error('Photo update failed; transaction rolled back; no sensitive data printed');}
