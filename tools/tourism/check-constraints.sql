-- Runs only inside a rolled-back transaction; does not change live data.
BEGIN;
DO $$
DECLARE admin_id uuid; place uuid; category uuid; caught boolean;
BEGIN
 SELECT id INTO admin_id FROM users WHERE role='ADMIN' AND status='ACTIVE' AND deleted_at IS NULL LIMIT 1;
 IF admin_id IS NULL THEN RAISE EXCEPTION 'No active admin'; END IF;
 caught:=false;
 BEGIN
  INSERT INTO tourism_places(created_by,updated_by) VALUES(admin_id,admin_id);
  SET CONSTRAINTS ALL IMMEDIATE;
 EXCEPTION WHEN check_violation THEN caught:=true;
 END;
 IF NOT caught THEN RAISE EXCEPTION 'Missing profile accepted'; END IF;
 SET CONSTRAINTS ALL DEFERRED;
 INSERT INTO tourism_places(created_by,updated_by) VALUES(admin_id,admin_id) RETURNING id INTO place;
 INSERT INTO tourism_place_profiles(place_id,name) VALUES(place,'Constraint check — rolled back');
 SET CONSTRAINTS ALL IMMEDIATE;
 SET CONSTRAINTS ALL DEFERRED;
 caught:=false;
 BEGIN
  UPDATE tourism_places SET publication_status='PUBLISHED' WHERE id=place;
  SET CONSTRAINTS ALL IMMEDIATE;
 EXCEPTION WHEN check_violation THEN caught:=true;
 END;
 IF NOT caught THEN RAISE EXCEPTION 'Invalid publication accepted'; END IF;
 SET CONSTRAINTS ALL DEFERRED;
 INSERT INTO tourism_categories(code,name,created_by,updated_by) VALUES('constraint-check-'||replace(gen_random_uuid()::text,'-',''),'Constraint check',admin_id,admin_id) RETURNING id INTO category;
 INSERT INTO tourism_place_categories VALUES(place,category);
 UPDATE tourism_place_profiles SET location=ST_SetSRID(ST_MakePoint(105,10),4326) WHERE place_id=place;
 UPDATE tourism_places SET publication_status='PUBLISHED' WHERE id=place;
 SET CONSTRAINTS ALL IMMEDIATE;
 SET CONSTRAINTS ALL DEFERRED;
 caught:=false;
 BEGIN
  DELETE FROM tourism_place_categories WHERE place_id=place;
  SET CONSTRAINTS ALL IMMEDIATE;
 EXCEPTION WHEN check_violation THEN caught:=true;
 END;
 IF NOT caught THEN RAISE EXCEPTION 'Published point without category accepted'; END IF;
 SET CONSTRAINTS ALL DEFERRED;
 caught:=false;
 BEGIN
  DELETE FROM tourism_place_profiles WHERE place_id=place;
  SET CONSTRAINTS ALL IMMEDIATE;
 EXCEPTION WHEN check_violation THEN caught:=true;
 END;
 IF NOT caught THEN RAISE EXCEPTION 'Profile removal accepted'; END IF;
 SET CONSTRAINTS ALL DEFERRED;
 caught:=false;
 BEGIN
  UPDATE tourism_place_profiles SET location=ST_SetSRID(ST_MakePoint(200,10),4326) WHERE place_id=place;
 EXCEPTION WHEN check_violation THEN caught:=true;
 END;
 IF NOT caught THEN RAISE EXCEPTION 'Out of bounds coordinate accepted'; END IF;
 INSERT INTO tourism_media(place_id,url,usage_rights,is_cover,created_by) VALUES(place,'https://example.org/a.jpg','Rolled back constraint check',true,admin_id);
 caught:=false;
 BEGIN
  INSERT INTO tourism_media(place_id,url,usage_rights,is_cover,created_by) VALUES(place,'https://example.org/b.jpg','Rolled back constraint check',true,admin_id);
 EXCEPTION WHEN unique_violation THEN caught:=true;
 END;
 IF NOT caught THEN RAISE EXCEPTION 'Duplicate covers accepted'; END IF;
 RAISE NOTICE 'PASS: one-to-one, publish conditions, category/profile removal, coordinates, one cover';
END $$;
ROLLBACK;
