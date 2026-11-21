-- Prepared only. Apply explicitly to an approved database; never run at API startup.
BEGIN;
CREATE TABLE tourism_places (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 publication_status text NOT NULL DEFAULT 'DRAFT' CHECK (publication_status IN ('DRAFT','PUBLISHED','HIDDEN')),
 created_by uuid NOT NULL REFERENCES users(id), updated_by uuid NOT NULL REFERENCES users(id),
 created_at timestamptz NOT NULL DEFAULT date_trunc('milliseconds',clock_timestamp()),
 updated_at timestamptz NOT NULL DEFAULT date_trunc('milliseconds',clock_timestamp()),
 hidden_reason text,
 CHECK (publication_status <> 'HIDDEN' OR length(btrim(hidden_reason)) > 0 AND hidden_reason IS NOT NULL)
);
CREATE TABLE tourism_place_profiles (
 place_id uuid PRIMARY KEY REFERENCES tourism_places(id),
 name text NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 255),
 alternative_names jsonb NOT NULL DEFAULT '[]' CHECK(jsonb_typeof(alternative_names)='array'),
 place_kind text NOT NULL CHECK(place_kind IN ('ATTRACTION','TOURISM_AREA')),
 location geometry(Point,4326), boundary geometry(Geometry,4326), entrance_location geometry(Point,4326),
 address_original text, address text, administrative_area jsonb, summary text, description text,
 opening_hours jsonb NOT NULL DEFAULT '[]' CHECK(jsonb_typeof(opening_hours)='array'),
 admission jsonb, phone text, email text, website text, visit_notes text,
 operation_status text NOT NULL DEFAULT 'UNKNOWN' CHECK(operation_status IN ('UNKNOWN','OPEN','TEMPORARILY_CLOSED','CLOSED')),
 recognition jsonb NOT NULL DEFAULT '[]' CHECK(jsonb_typeof(recognition)='array'),
 verification jsonb NOT NULL DEFAULT '[]' CHECK(jsonb_typeof(verification)='array'),
 CHECK(location IS NULL OR (NOT ST_IsEmpty(location) AND ST_X(location) BETWEEN -180 AND 180 AND ST_Y(location) BETWEEN -90 AND 90)),
 CHECK(entrance_location IS NULL OR (NOT ST_IsEmpty(entrance_location) AND ST_X(entrance_location) BETWEEN -180 AND 180 AND ST_Y(entrance_location) BETWEEN -90 AND 90)),
 CHECK(boundary IS NULL OR (GeometryType(boundary) IN ('POLYGON','MULTIPOLYGON') AND NOT ST_IsEmpty(boundary) AND ST_IsValid(boundary) AND ST_XMin(Box3D(boundary))>=-180 AND ST_XMax(Box3D(boundary))<=180 AND ST_YMin(Box3D(boundary))>=-90 AND ST_YMax(Box3D(boundary))<=90))
);
CREATE INDEX tourism_profile_location_gist ON tourism_place_profiles USING gist(location);
CREATE INDEX tourism_profile_name_idx ON tourism_place_profiles(lower(name));
CREATE INDEX tourism_publication_idx ON tourism_places(publication_status,id);
CREATE TABLE tourism_categories (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), code text NOT NULL UNIQUE CHECK(code ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
 name text NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 255), description text, is_active boolean NOT NULL DEFAULT true,
 created_by uuid NOT NULL REFERENCES users(id), updated_by uuid NOT NULL REFERENCES users(id),
 created_at timestamptz NOT NULL DEFAULT date_trunc('milliseconds',clock_timestamp()),
 updated_at timestamptz NOT NULL DEFAULT date_trunc('milliseconds',clock_timestamp())
);
CREATE TABLE tourism_place_categories (
 place_id uuid NOT NULL REFERENCES tourism_places(id), category_id uuid NOT NULL REFERENCES tourism_categories(id),
 PRIMARY KEY(place_id,category_id)
);
CREATE INDEX tourism_category_places_idx ON tourism_place_categories(category_id,place_id);
CREATE TABLE tourism_media (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), place_id uuid NOT NULL REFERENCES tourism_places(id),
 url text NOT NULL, caption text, credit text, usage_rights text NOT NULL CHECK(length(btrim(usage_rights))>0), source_url text,
 sort_order integer NOT NULL DEFAULT 0 CHECK(sort_order>=0), is_cover boolean NOT NULL DEFAULT false,
 created_by uuid NOT NULL REFERENCES users(id), created_at timestamptz NOT NULL DEFAULT date_trunc('milliseconds',clock_timestamp())
);
CREATE UNIQUE INDEX tourism_one_cover ON tourism_media(place_id) WHERE is_cover;
CREATE INDEX tourism_media_place_idx ON tourism_media(place_id,sort_order,id);
CREATE TABLE tourism_place_reports (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), place_id uuid NOT NULL REFERENCES tourism_places(id), reporter_id uuid NOT NULL REFERENCES users(id),
 reason text NOT NULL CHECK(reason IN ('WRONG_LOCATION','WRONG_INFORMATION','CLOSED','DUPLICATE','INAPPROPRIATE_MEDIA','OTHER')),
 description text NOT NULL CHECK(length(btrim(description))>0), suggested_location geometry(Point,4326),
 evidence jsonb NOT NULL DEFAULT '[]' CHECK(jsonb_typeof(evidence)='array'),
 status text NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','IN_REVIEW','RESOLVED','DISMISSED')),
 assigned_to uuid REFERENCES users(id), resolution_note text,
 created_at timestamptz NOT NULL DEFAULT date_trunc('milliseconds',clock_timestamp()),
 updated_at timestamptz NOT NULL DEFAULT date_trunc('milliseconds',clock_timestamp()), resolved_at timestamptz,
 CHECK(suggested_location IS NULL OR (reason='WRONG_LOCATION' AND NOT ST_IsEmpty(suggested_location) AND ST_X(suggested_location) BETWEEN -180 AND 180 AND ST_Y(suggested_location) BETWEEN -90 AND 90)),
 CHECK((status IN ('RESOLVED','DISMISSED') AND assigned_to IS NOT NULL AND resolution_note IS NOT NULL AND length(btrim(resolution_note))>0 AND resolved_at IS NOT NULL)
 OR (status IN ('PENDING','IN_REVIEW') AND resolved_at IS NULL)),
 CHECK(status<>'IN_REVIEW' OR assigned_to IS NOT NULL)
);
CREATE INDEX tourism_reports_owner_idx ON tourism_place_reports(reporter_id,created_at DESC);
CREATE INDEX tourism_reports_queue_idx ON tourism_place_reports(status,created_at);
-- Deferred consistency: a place must always have exactly one profile at commit.
-- Publication must remain valid even when profile/category links are changed directly.
CREATE FUNCTION tourism_check_place() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE pid uuid; ps text; affected uuid[];
BEGIN
 IF TG_TABLE_NAME='tourism_places' THEN affected:=ARRAY[NEW.id,OLD.id];
 ELSE affected:=ARRAY[NEW.place_id,OLD.place_id]; END IF;
 FOREACH pid IN ARRAY affected LOOP
 IF pid IS NULL THEN CONTINUE; END IF;
 SELECT publication_status INTO ps FROM tourism_places WHERE id=pid;
 IF NOT FOUND THEN CONTINUE; END IF;
 IF NOT EXISTS(SELECT 1 FROM tourism_place_profiles WHERE place_id=pid) THEN
  RAISE EXCEPTION 'Tourism place requires one profile' USING ERRCODE='23514';
 END IF;
 IF ps='PUBLISHED' AND (NOT EXISTS(SELECT 1 FROM tourism_place_profiles WHERE place_id=pid AND location IS NOT NULL)
 OR NOT EXISTS(SELECT 1 FROM tourism_place_categories WHERE place_id=pid)) THEN
  RAISE EXCEPTION 'Published tourism place needs location and category' USING ERRCODE='23514';
 END IF;
 END LOOP;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER tourism_place_consistency AFTER INSERT OR UPDATE ON tourism_places DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION tourism_check_place();
CREATE CONSTRAINT TRIGGER tourism_profile_consistency AFTER INSERT OR UPDATE OR DELETE ON tourism_place_profiles DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION tourism_check_place();
CREATE CONSTRAINT TRIGGER tourism_category_consistency AFTER INSERT OR UPDATE OR DELETE ON tourism_place_categories DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION tourism_check_place();
COMMIT;
