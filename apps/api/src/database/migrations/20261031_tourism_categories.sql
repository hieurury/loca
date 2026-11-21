-- Explicitly approved follow-up: one tourism classification via categories.
BEGIN;
LOCK TABLE tourism_places, tourism_place_profiles, tourism_categories, tourism_place_categories IN SHARE ROW EXCLUSIVE MODE;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM tourism_categories) AND NOT EXISTS(SELECT 1 FROM users WHERE role::text='ADMIN') THEN
   RAISE EXCEPTION 'Missing admin taxonomy owner';
 END IF;
END $$;
INSERT INTO tourism_categories(code,name,created_by,updated_by)
SELECT v.code,v.name,owner.created_by,owner.updated_by
FROM (VALUES ('khu-du-lich','Khu du lịch'),('khu-sinh-thai','Khu sinh thái'),('di-tich-lich-su','Di tích lịch sử'),('khu-vuc-van-hoa','Khu vực văn hóa')) v(code,name)
CROSS JOIN (SELECT created_by,updated_by FROM (SELECT created_by,updated_by,0 AS priority FROM tourism_categories UNION ALL SELECT id,id,1 FROM users WHERE role::text='ADMIN') owners ORDER BY priority LIMIT 1) owner
ON CONFLICT(code) DO UPDATE SET name=EXCLUDED.name,is_active=true,updated_at=date_trunc('milliseconds',clock_timestamp());
-- Preserve existing assignments by mapping old broad groups; Ninh Kieu is cultural public space.
INSERT INTO tourism_place_categories(place_id,category_id)
SELECT DISTINCT pc.place_id,new.id FROM tourism_place_categories pc
JOIN tourism_categories old ON old.id=pc.category_id
JOIN tourism_place_profiles f ON f.place_id=pc.place_id
JOIN tourism_categories new ON new.code=CASE
 WHEN f.name='Bến Ninh Kiều' OR old.code='canh-quan-song-nuoc' THEN 'khu-vuc-van-hoa'
 ELSE 'di-tich-lich-su' END
WHERE old.code IN ('van-hoa-lich-su','canh-quan-song-nuoc')
ON CONFLICT DO NOTHING;
DELETE FROM tourism_place_categories WHERE category_id IN (SELECT id FROM tourism_categories WHERE code IN ('van-hoa-lich-su','canh-quan-song-nuoc'));
DELETE FROM tourism_categories WHERE code IN ('van-hoa-lich-su','canh-quan-song-nuoc');
ALTER TABLE tourism_place_profiles DROP COLUMN IF EXISTS place_kind;
UPDATE tourism_places SET updated_at=GREATEST(date_trunc('milliseconds',clock_timestamp()),updated_at+interval '1 millisecond');
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM tourism_places p WHERE publication_status='PUBLISHED' AND NOT EXISTS(SELECT 1 FROM tourism_place_categories pc WHERE pc.place_id=p.id)) THEN
 RAISE EXCEPTION 'Published place missing category'; END IF;
END $$;
COMMIT;
