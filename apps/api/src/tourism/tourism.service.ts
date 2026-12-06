import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import {
  buildAreaFilterSql,
  buildLexicalMatchSql,
  detectLexicalExtensions,
  type LexicalExtensionFlags,
} from '../ai/tools/lexical-search.util.js';
import { emitRagSyncEvent } from '../ai/rag/rag-sync.events.js';
import {
  categoryInput,
  placeInput,
  publicationInput,
  queryInput,
  object,
  text,
  uuid,
  timestamp,
  geometry,
  type Obj,
} from './tourism.validation.js';

export interface TourismAiSearchParams {
  lat?: number;
  lng?: number;
  radiusKm?: number;
  bbox?: [number, number, number, number];
  categoryCode?: string;
  keyword?: string;
  province?: string;
  limit?: number;
}
const jsonFields = new Set([
  'alternative_names',
  'administrative_area',
  'opening_hours',
  'admission',
  'recognition',
  'verification',
]);
const geoFields = new Set(['location', 'boundary', 'entrance_location']);
const profileColumns = [
  'name',
  'alternative_names',
  'location',
  'boundary',
  'entrance_location',
  'address_original',
  'address',
  'administrative_area',
  'summary',
  'description',
  'opening_hours',
  'admission',
  'phone',
  'email',
  'website',
  'visit_notes',
  'operation_status',
  'recognition',
  'verification',
];
const profileSelect = `(to_jsonb(f)-'location'-'boundary'-'entrance_location') || jsonb_build_object('location',ST_AsGeoJSON(f.location)::jsonb,'boundary',ST_AsGeoJSON(f.boundary)::jsonb,'entrance_location',ST_AsGeoJSON(f.entrance_location)::jsonb)`;
const placeSelect = `SELECT p.*, ${profileSelect} AS profile,
      COALESCE((SELECT jsonb_agg(to_jsonb(c) ORDER BY c.code) FROM tourism_categories c JOIN tourism_place_categories pc ON pc.category_id=c.id WHERE pc.place_id=p.id),'[]'::jsonb) AS categories,
      COALESCE((SELECT jsonb_agg(to_jsonb(a) ORDER BY a.sort_order,a.id) FROM tourism_media a WHERE a.place_id=p.id),'[]'::jsonb) AS media
      FROM tourism_places p JOIN tourism_place_profiles f ON f.place_id=p.id`;
@Injectable()
export class TourismService {
  constructor(@Inject(DataSource) private readonly db: DataSource) {}
  private async run<T>(
    actor: string | null,
    action: (m: EntityManager) => Promise<T>,
    adminOnly = true,
  ): Promise<T> {
    try {
      return await this.db.transaction(async (m) => {
        await m.query("SET LOCAL lock_timeout='5s'");
        await m.query("SET LOCAL statement_timeout='10s'");
        if (actor) {
          const [u] = await m.query(
            `SELECT id FROM users WHERE id=$1 ${adminOnly ? "AND role='ADMIN'" : ''} AND status='ACTIVE' AND deleted_at IS NULL FOR SHARE`,
            [actor],
          );
          if (!u)
            throw new ForbiddenException(
              adminOnly
                ? 'Cần tài khoản ADMIN đang hoạt động'
                : 'Cần tài khoản đang hoạt động',
            );
        }
        const [ready] = await m.query(
          "SELECT to_regclass('tourism_places') IS NOT NULL AND to_regclass('tourism_place_profiles') IS NOT NULL AND to_regclass('tourism_categories') IS NOT NULL AND to_regclass('tourism_media') IS NOT NULL AND to_regclass('tourism_place_categories') IS NOT NULL AS ready",
        );
        if (!ready?.ready)
          throw new ServiceUnavailableException(
            'Schema Du lịch chưa được áp dụng',
          );
        return action(m);
      });
    } catch (e) {
      if (e instanceof HttpException) throw e;
      const code = String((e as { code?: string }).code);
      if (['42P01', '42703', '3F000', '42883'].includes(code))
        throw new ServiceUnavailableException('Schema Du lịch chưa sẵn sàng');
      if (['23505', '40001', '40P01', '55P03'].includes(code))
        throw new ConflictException(
          'Dữ liệu trùng hoặc đã thay đổi; tải lại và kiểm tra',
        );
      if (['23503', '23514', '23502', '22P02', '22023', 'XX000'].includes(code))
        throw new BadRequestException(
          'Dữ liệu địa điểm hoặc tham chiếu không hợp lệ',
        );
      throw e;
    }
  }
  private async read(m: EntityManager, id: string) {
    const [row] = await m.query(
      `${placeSelect} WHERE p.id=$1`,
      [id],
    );
    if (!row) throw new NotFoundException('Không tìm thấy địa điểm');
    return row;
  }
  private async lock(m: EntityManager, id: string, expected: unknown) {
    const [p] = await m.query(
      'SELECT * FROM tourism_places WHERE id=$1 FOR UPDATE',
      [id],
    );
    if (!p) throw new NotFoundException('Không tìm thấy địa điểm');
    if (new Date(p.updated_at).toISOString() !== expected)
      throw new ConflictException(
        'Địa điểm đã thay đổi; tải lại trước khi lưu',
      );
    return p;
  }
  private async touch(m: EntityManager, id: string, actor: string) {
    await m.query(
      "UPDATE tourism_places SET updated_by=$2,updated_at=GREATEST(date_trunc('milliseconds',clock_timestamp()),updated_at+interval '1 millisecond') WHERE id=$1",
      [id, actor],
    );
  }
  private verification(actor: string, profile: Obj, previous: Obj[] = []) {
    for (const record of profile.verification as Obj[]) {
      if (
        record.verified_by !== actor &&
        !previous.some((old) => isDeepStrictEqual(old, record))
      )
        throw new BadRequestException(
          'Không được gán hoặc sửa xác minh dưới danh tính admin khác',
        );
    }
  }
  private async writeProfile(m: EntityManager, id: string, profile: Obj) {
    const values: unknown[] = [id];
    const expressions = profileColumns.map((k) => {
      let value = profile[k] ?? null;
      values.push(
        jsonFields.has(k) || geoFields.has(k)
          ? value === null
            ? null
            : JSON.stringify(value)
          : value,
      );
      const n = values.length;
      return geoFields.has(k)
        ? `ST_SetSRID(ST_GeomFromGeoJSON($${n}::text),4326)`
        : jsonFields.has(k)
          ? `$${n}::jsonb`
          : `$${n}`;
    });
    await m.query(
      `INSERT INTO tourism_place_profiles(place_id,${profileColumns.join(',')}) VALUES($1,${expressions.join(',')}) ON CONFLICT(place_id) DO UPDATE SET ${profileColumns.map((k) => `${k}=EXCLUDED.${k}`).join(',')}`,
      values,
    );
  }
  private async related(
    m: EntityManager,
    id: string,
    data: Obj,
    actor: string,
  ) {
    const wanted = data.category_ids as string[];
    // Lock taxonomy so deactivation cannot race attaching an inactive category.
    const cats = await m.query(
      'SELECT id,is_active FROM tourism_categories WHERE id=ANY($1::uuid[]) ORDER BY id FOR SHARE',
      [wanted],
    );
    if (cats.length !== wanted.length)
      throw new BadRequestException('Phân loại không tồn tại');
    const existing = await m.query(
      'SELECT category_id FROM tourism_place_categories WHERE place_id=$1',
      [id],
    );
    const old = new Set(
      existing.map((c: { category_id: string }) => c.category_id),
    );
    if (
      cats.some(
        (c: { id: string; is_active: boolean }) =>
          !c.is_active && !old.has(c.id),
      )
    )
      throw new BadRequestException(
        'Không thể thêm phân loại đã ngừng hoạt động',
      );
    await m.query('DELETE FROM tourism_place_categories WHERE place_id=$1', [
      id,
    ]);
    for (const category of wanted)
      await m.query(
        'INSERT INTO tourism_place_categories(place_id,category_id) VALUES($1,$2)',
        [id, category],
      );
    const images = data.media as Obj[];
    const oldImages = await m.query(
      'SELECT * FROM tourism_media WHERE place_id=$1 FOR UPDATE',
      [id],
    );
    const ids = new Set(oldImages.map((v: { id: string }) => v.id));
    if (images.some((v) => v.id && !ids.has(v.id)))
      throw new BadRequestException('Ảnh không thuộc địa điểm này');
    const keep = images.filter((v) => v.id).map((v) => v.id);
    await m.query(
      'DELETE FROM tourism_media WHERE place_id=$1 AND NOT(id=ANY($2::uuid[]))',
      [id, keep],
    );
    await m.query('UPDATE tourism_media SET is_cover=false WHERE place_id=$1', [
      id,
    ]);
    for (const a of images) {
      const params = [
        a.id ?? randomUUID(),
        id,
        a.url,
        a.caption ?? null,
        a.credit ?? null,
        a.usage_rights,
        a.source_url ?? null,
        a.sort_order,
        a.is_cover,
        actor,
      ];
      await m.query(
        `INSERT INTO tourism_media(id,place_id,url,caption,credit,usage_rights,source_url,sort_order,is_cover,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
        ON CONFLICT(id) DO UPDATE SET url=EXCLUDED.url,caption=EXCLUDED.caption,credit=EXCLUDED.credit,usage_rights=EXCLUDED.usage_rights,source_url=EXCLUDED.source_url,sort_order=EXCLUDED.sort_order,is_cover=EXCLUDED.is_cover`,
        params,
      );
    }
  }
  private async publishable(m: EntityManager, id: string) {
    const [r] = await m.query(
      `SELECT f.location IS NOT NULL AND length(btrim(f.name))>0 AND EXISTS(SELECT 1 FROM tourism_place_categories WHERE place_id=f.place_id) AS valid FROM tourism_place_profiles f WHERE f.place_id=$1`,
      [id],
    );
    if (!r?.valid)
      throw new BadRequestException(
        'Công khai cần tên, tọa độ và ít nhất một phân loại',
      );
  }
  async create(actor: string, body: unknown) {
    const data = placeInput(body, actor);
    this.verification(actor, data.profile as Obj);
    return this.run(actor, async (m) => {
      const [p] = await m.query(
        'INSERT INTO tourism_places(created_by,updated_by) VALUES($1,$1) RETURNING id',
        [actor],
      );
      await this.writeProfile(m, p.id, data.profile as Obj);
      await this.related(m, p.id, data, actor);
      return this.read(m, p.id);
    });
  }
  async update(actor: string, id: string, body: unknown) {
    const data = placeInput(body, actor, true);
    const result = await this.run(actor, async (m) => {
      const p = await this.lock(m, id, data.expected_updated_at);
      const previous = await this.read(m, id);
      this.verification(
        actor,
        data.profile as Obj,
        previous.profile.verification,
      );
      await this.writeProfile(m, id, data.profile as Obj);
      await this.related(m, id, data, actor);
      if (p.publication_status === 'PUBLISHED') await this.publishable(m, id);
      await this.touch(m, id, actor);
      return this.read(m, id);
    });
    emitRagSyncEvent({ sourceType: 'tourism', sourceId: id, action: 'upsert' });
    return result;
  }
  async publication(actor: string, id: string, body: unknown) {
    const data = publicationInput(body);
    const result = await this.run(actor, async (m) => {
      await this.lock(m, id, data.expected_updated_at);
      if (data.publication_status === 'PUBLISHED')
        await this.publishable(m, id);
      await m.query(
        'UPDATE tourism_places SET publication_status=$2,hidden_reason=$3 WHERE id=$1',
        [id, data.publication_status, data.hidden_reason],
      );
      await this.touch(m, id, actor);
      return this.read(m, id);
    });
    emitRagSyncEvent({
      sourceType: 'tourism',
      sourceId: id,
      action: data.publication_status === 'PUBLISHED' ? 'upsert' : 'delete',
    });
    return result;
  }
  get(actor: string, id: string) {
    return this.run(actor, (m) => this.read(m, id));
  }
  list(actor: string, query: unknown) {
    const q = queryInput(query);
    return this.run(actor, (m) => this.search(m, q));
  }
  private async search(m: EntityManager, q: Obj, publicOnly = false) {
    const args: unknown[] = [];
    const where: string[] = [];
    const bind = (v: unknown) => {
      args.push(v);
      return `$${args.length}`;
    };
    const hasCoords = typeof q.lat === 'number' && typeof q.lng === 'number';
    if (publicOnly) where.push("p.publication_status='PUBLISHED'");
    else if (q.publication_status)
      where.push(`p.publication_status=${bind(q.publication_status)}`);
    if (q.q)
      where.push(
        `position(lower(${bind(q.q)}) in lower(coalesce(f.name,'') || ' ' || coalesce(f.alternative_names::text,'') || ' ' || coalesce(f.address,'') || ' ' || coalesce(f.administrative_area::text,'') || ' ' || coalesce(f.summary,'')))>0`,
      );
    if (q.category_id)
      where.push(
        `EXISTS(SELECT 1 FROM tourism_place_categories c WHERE c.place_id=p.id AND c.category_id=${bind(q.category_id)})`,
      );
    let originExpr = '';
    if (hasCoords && typeof q.radius_km === 'number') {
      const lngParam = bind(q.lng);
      const latParam = bind(q.lat);
      originExpr = `ST_SetSRID(ST_MakePoint(${lngParam}::float8, ${latParam}::float8), 4326)::geography`;
      where.push('f.location IS NOT NULL');
      where.push(
        `ST_DWithin(f.location::geography, ${originExpr}, ${bind(q.radius_km * 1000)}::float8)`,
      );
    }
    if (q.bbox) {
      const b = q.bbox as number[];
      where.push(
        `ST_Intersects(f.location,ST_MakeEnvelope(${b.map(bind).join(',')},4326))`,
      );
    }
    const clause = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const [count] = await m.query(
      `SELECT count(*)::int AS total FROM tourism_places p JOIN tourism_place_profiles f ON f.place_id=p.id ${clause}`,
      args,
    );
    const itemArgs = [...args];
    const bindItem = (v: unknown) => {
      itemArgs.push(v);
      return `$${itemArgs.length}`;
    };
    if (hasCoords && !originExpr) {
      const lngParam = bindItem(q.lng);
      const latParam = bindItem(q.lat);
      originExpr = `ST_SetSRID(ST_MakePoint(${lngParam}::float8, ${latParam}::float8), 4326)::geography`;
    }
    const distanceSelect = hasCoords
      ? `, ROUND(ST_Distance(f.location::geography, ${originExpr})::numeric, 1)::float8 AS distance_meters`
      : '';
    const orderBy = hasCoords
      ? `ST_Distance(f.location::geography, ${originExpr}) ASC NULLS LAST, lower(f.name), p.id`
      : 'lower(f.name), p.id';
    const items = await m.query(
      `SELECT p.*, ${profileSelect} AS profile,
      COALESCE((SELECT jsonb_agg(to_jsonb(c) ORDER BY c.code) FROM tourism_categories c JOIN tourism_place_categories pc ON pc.category_id=c.id WHERE pc.place_id=p.id),'[]'::jsonb) AS categories,
      COALESCE((SELECT jsonb_agg(to_jsonb(a) ORDER BY a.sort_order,a.id) FROM tourism_media a WHERE a.place_id=p.id),'[]'::jsonb) AS media${distanceSelect}
      FROM tourism_places p JOIN tourism_place_profiles f ON f.place_id=p.id ${clause} ORDER BY ${orderBy} LIMIT ${bindItem(q.limit)} OFFSET ${bindItem((Number(q.page) - 1) * Number(q.limit))}`,
      itemArgs,
    );
    return { items, total: count.total, page: q.page, limit: q.limit };
  }
  categories(actor: string) {
    return this.run(actor, (m) =>
      m.query('SELECT * FROM tourism_categories ORDER BY code,id'),
    );
  }
  createCategory(actor: string, body: unknown) {
    const data = categoryInput(body);
    return this.run(actor, async (m) => {
      const [c] = await m.query(
        'INSERT INTO tourism_categories(code,name,description,is_active,created_by,updated_by) VALUES($1,$2,$3,$4,$5,$5) RETURNING *',
        [
          data.code,
          data.name,
          data.description ?? null,
          data.is_active ?? true,
          actor,
        ],
      );
      return c;
    });
  }
  updateCategory(actor: string, id: string, body: unknown) {
    const data = categoryInput(body, true);
    return this.run(actor, async (m) => {
      const [c] = await m.query(
        'SELECT * FROM tourism_categories WHERE id=$1 FOR UPDATE',
        [id],
      );
      if (!c) throw new NotFoundException('Không có phân loại');
      if (new Date(c.updated_at).toISOString() !== data.expected_updated_at)
        throw new ConflictException('Phân loại đã đổi; tải lại');
      const [updated] = await m.query(
        "UPDATE tourism_categories SET code=$2,name=$3,description=$4,is_active=$5,updated_by=$6,updated_at=GREATEST(date_trunc('milliseconds',clock_timestamp()),updated_at+interval '1 millisecond') WHERE id=$1 RETURNING *",
        [
          id,
          data.code ?? c.code,
          data.name ?? c.name,
          data.description === undefined ? c.description : data.description,
          data.is_active ?? c.is_active,
          actor,
        ],
      );
      return updated;
    });
  }
  async publicPlaces(query: unknown) {
    const q = queryInput(query);
    if (q.publication_status && q.publication_status !== 'PUBLISHED')
      throw new BadRequestException('Chỉ hỗ trợ địa điểm công khai');
    return this.run(null, async (m) => {
      const result = await this.search(m, q, true);
      return {
        type: 'FeatureCollection',
        features: result.items.map(publicFeature),
        total: result.total,
        page: result.page,
        limit: result.limit,
      };
    });
  }
  publicPlace(id: string) {
    return this.run(null, async (m) => {
      const row = await this.read(m, id);
      if (row.publication_status !== 'PUBLISHED')
        throw new NotFoundException('Không tìm thấy địa điểm');
      return publicFeature(row);
    });
  }
  private lexicalExtCache?: {
    checkedAt: number;
    flags: LexicalExtensionFlags;
  };

  async searchPublicForAi(params: TourismAiSearchParams = {}) {
    const limit = Math.max(1, Math.min(30, Math.round(params.limit ?? 15)));
    const radiusKm = Math.max(0.1, Math.min(100, Number(params.radiusKm ?? 25)));
    const radiusMeters = radiusKm * 1000;
    const hasCoords =
      typeof params.lat === 'number' &&
      typeof params.lng === 'number' &&
      Number.isFinite(params.lat) &&
      Number.isFinite(params.lng) &&
      Math.abs(params.lat) <= 90 &&
      Math.abs(params.lng) <= 180;

    return this.run(null, async (m) => {
      const now = Date.now();
      let extensions: LexicalExtensionFlags;
      if (this.lexicalExtCache && now - this.lexicalExtCache.checkedAt < 60_000) {
        extensions = this.lexicalExtCache.flags;
      } else {
        extensions = await detectLexicalExtensions((sql) => m.query(sql));
        this.lexicalExtCache = { checkedAt: now, flags: extensions };
      }

      const args: unknown[] = [];
      const bind = (v: unknown) => {
        args.push(v);
        return `$${args.length}`;
      };

      const where: string[] = ["p.publication_status = 'PUBLISHED'"];
      let distanceSelect = 'NULL::float8 AS "distanceKm"';
      let distanceOrderExpr = '';

      if (hasCoords) {
        const lngParam = bind(params.lng);
        const latParam = bind(params.lat);
        const radiusParam = bind(radiusMeters);
        const originExpr = `ST_SetSRID(ST_MakePoint(${lngParam}, ${latParam}), 4326)::geography`;
        where.push('f.location IS NOT NULL');
        where.push(
          `ST_DWithin(f.location::geography, ${originExpr}, ${radiusParam})`,
        );
        distanceSelect = `ROUND((ST_Distance(f.location::geography, ${originExpr}) / 1000)::numeric, 2)::float8 AS "distanceKm"`;
        distanceOrderExpr = `ST_Distance(f.location::geography, ${originExpr}) ASC`;
      } else if (
        Array.isArray(params.bbox) &&
        params.bbox.length === 4 &&
        params.bbox.every((n) => typeof n === 'number' && Number.isFinite(n))
      ) {
        where.push(
          `ST_Intersects(f.location, ST_MakeEnvelope(${params.bbox.map(bind).join(',')}, 4326))`,
        );
      }

      const categoryCode = params.categoryCode?.trim();
      if (categoryCode && categoryCode !== 'all') {
        const catParam = bind(categoryCode);
        where.push(
          `EXISTS (SELECT 1 FROM tourism_place_categories pc JOIN tourism_categories tc ON tc.id = pc.category_id WHERE pc.place_id = p.id AND tc.code = ${catParam} AND tc.is_active = true)`,
        );
      }

      const provinceFilter = params.province?.trim();
      if (provinceFilter) {
        const areaSql = buildAreaFilterSql({
          expr: "coalesce(f.administrative_area::text,'') || ' ' || coalesce(f.address,'')",
          area: provinceFilter,
          extensions,
          bind,
        });
        if (areaSql) {
          where.push(areaSql);
        }
      }

      let lexicalScoreExpr = '';
      const keyword = params.keyword?.trim() ?? '';
      if (keyword) {
        const docExpr =
          "lower(coalesce(f.name,'') || ' ' || coalesce(f.alternative_names::text,'') || ' ' || coalesce(f.address,'') || ' ' || coalesce(f.administrative_area::text,'') || ' ' || coalesce(f.summary,'') || ' ' || coalesce(f.description,'') || ' ' || coalesce(f.visit_notes,''))";
        const nameExpr = "lower(coalesce(f.name,''))";
        const lexical = buildLexicalMatchSql({
          docExpr,
          nameExpr,
          keyword,
          extensions,
          bind,
        });
        if (lexical) {
          where.push(lexical.whereSql);
          lexicalScoreExpr = lexical.scoreSql;
        }
      }

      const orderParts: string[] = [];
      if (lexicalScoreExpr) orderParts.push(`${lexicalScoreExpr} DESC`);
      if (distanceOrderExpr) orderParts.push(distanceOrderExpr);
      orderParts.push('lower(f.name) ASC');
      orderParts.push('p.id ASC');

      const limitParam = bind(limit);
      const rows = await m.query(
        `SELECT p.*, ${profileSelect} AS profile,
          COALESCE((SELECT jsonb_agg(to_jsonb(c) ORDER BY c.code) FROM tourism_categories c JOIN tourism_place_categories pc ON pc.category_id=c.id WHERE pc.place_id=p.id),'[]'::jsonb) AS categories,
          COALESCE((SELECT jsonb_agg(to_jsonb(a) ORDER BY a.sort_order,a.id) FROM tourism_media a WHERE a.place_id=p.id),'[]'::jsonb) AS media,
          ${distanceSelect}
          FROM tourism_places p JOIN tourism_place_profiles f ON f.place_id=p.id
          WHERE ${where.join(' AND ')}
          ORDER BY ${orderParts.join(', ')}
          LIMIT ${limitParam}`,
        args,
      );

      const features = rows.map((row: any) => ({
        ...publicFeature(row),
        distanceKm: row.distanceKm ?? null,
      }));
      return {
        features,
        total: features.length,
        retrievalMode: 'postgis_lexical' as const,
      };
    });
  }

  publicCategories() {
    return this.run(null, (m) =>
      m.query(
        'SELECT id,code,name,description,is_active FROM tourism_categories ORDER BY name,id',
      ),
    );
  }
  async report(actor: string, id: string, body: unknown) {
    const o = object(body, [
      'id',
      'reason',
      'description',
      'suggested_location',
      'evidence',
    ]);
    const key = uuid(o.id);
    const reason = text(o.reason, 'Lý do', 50);
    if (
      ![
        'WRONG_LOCATION',
        'WRONG_INFORMATION',
        'CLOSED',
        'DUPLICATE',
        'INAPPROPRIATE_MEDIA',
        'OTHER',
      ].includes(reason)
    )
      throw new BadRequestException('Lý do không hợp lệ');
    const description = text(o.description, 'Mô tả', 4000);
    const point = geometry(o.suggested_location ?? null);
    if (point && reason !== 'WRONG_LOCATION')
      throw new BadRequestException('Ghim đề xuất chỉ dành cho sai vị trí');
    if (
      o.evidence !== undefined &&
      (!Array.isArray(o.evidence) || o.evidence.length > 5)
    )
      throw new BadRequestException('Tối đa 5 bằng chứng');
    const evidence = ((o.evidence as unknown[]) ?? []).map((v) => {
      const e = object(v, ['kind', 'reference', 'caption']);
      if (!['IMAGE', 'URL'].includes(String(e.kind)))
        throw new BadRequestException('Bằng chứng không hợp lệ');
      const reference = text(e.reference, 'Nguồn bằng chứng', 2048);
      let parsed: URL;
      try {
        parsed = new URL(reference);
      } catch {
        throw new BadRequestException('URL bằng chứng không hợp lệ');
      }
      if (
        !['https:', 'http:'].includes(parsed.protocol) ||
        parsed.username ||
        parsed.password
      )
        throw new BadRequestException('URL bằng chứng không hợp lệ');
      return {
        kind: e.kind,
        reference,
        caption: e.caption == null ? null : text(e.caption, 'Chú thích', 500),
      };
    });
    return this.run(
      actor,
      async (m) => {
        await m.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [
          'tourism-report:' + actor,
        ]);
        const [existing] = await m.query(
          'SELECT *,ST_AsGeoJSON(suggested_location)::jsonb AS suggested_location FROM tourism_place_reports WHERE id=$1',
          [key],
        );
        if (existing) {
          if (
            existing.reporter_id !== actor ||
            existing.place_id !== id ||
            existing.reason !== reason ||
            existing.description !== description ||
            !isDeepStrictEqual(existing.evidence, evidence) ||
            !isDeepStrictEqual(existing.suggested_location, point)
          )
            throw new ConflictException('Mã báo cáo đã được sử dụng');
          return { id: existing.id, status: existing.status };
        }
        const [p] = await m.query(
          "SELECT id FROM tourism_places WHERE id=$1 AND publication_status='PUBLISHED' FOR SHARE",
          [id],
        );
        if (!p) throw new NotFoundException('Địa điểm không còn công khai');
        const [rate] = await m.query(
          "SELECT count(*)::int AS count FROM tourism_place_reports WHERE reporter_id=$1 AND created_at>clock_timestamp()-interval '1 hour'",
          [actor],
        );
        if (rate.count >= 10)
          throw new BadRequestException(
            'Bạn đã gửi nhiều báo cáo. Vui lòng thử lại sau.',
          );
        const [created] = await m.query(
          `INSERT INTO tourism_place_reports(id,place_id,reporter_id,reason,description,suggested_location,evidence) VALUES($1,$2,$3,$4,$5,ST_SetSRID(ST_GeomFromGeoJSON($6::text),4326),$7::jsonb) RETURNING id,status`,
          [
            key,
            id,
            actor,
            reason,
            description,
            point ? JSON.stringify(point) : null,
            JSON.stringify(evidence),
          ],
        );
        return created;
      },
      false,
    );
  }
  myReports(actor: string) {
    return this.run(
      actor,
      (m) =>
        m.query(
          `SELECT r.id,r.place_id,f.name,r.reason,r.description,ST_AsGeoJSON(r.suggested_location)::jsonb AS suggested_location,r.evidence,r.status,r.resolution_note,r.created_at,r.updated_at,r.resolved_at FROM tourism_place_reports r JOIN tourism_place_profiles f ON f.place_id=r.place_id WHERE r.reporter_id=$1 ORDER BY r.created_at DESC LIMIT 100`,
          [actor],
        ),
      false,
    );
  }
  reports(actor: string, query: unknown = {}) {
    const input = object(query, ['page', 'limit', 'status', 'q']);
    if (Object.values(input).some(value => typeof value !== 'string' && typeof value !== 'number'))
      throw new BadRequestException('Bộ lọc báo cáo không hợp lệ');
    const page = input.page === undefined ? 1 : Number(input.page);
    const limit = input.limit === undefined ? 20 : Number(input.limit);
    const status = input.status === undefined ? '' : String(input.status);
    const search = input.q === undefined ? '' : String(input.q).trim();
    if (!Number.isSafeInteger(page) || page < 1 || page > 1000000 ||
      !Number.isSafeInteger(limit) || limit < 1 || limit > 100 || search.length > 200 ||
      !['', 'PENDING', 'IN_REVIEW', 'RESOLVED', 'DISMISSED'].includes(status))
      throw new BadRequestException('Bộ lọc báo cáo không hợp lệ');
    return this.run(actor, async (m) => {
      const from = `FROM tourism_place_reports r JOIN tourism_place_profiles f ON f.place_id=r.place_id
        LEFT JOIN user_profiles reporter ON reporter.user_id=r.reporter_id
        WHERE ($1='' OR r.status=$1) AND ($2='' OR strpos(lower(concat_ws(' ',f.name,r.description,r.reason,r.id::text,reporter.full_name)),lower($2))>0)`;
      const [count] = await m.query(`SELECT count(*)::int AS total ${from}`, [status, search]);
      const items = await m.query(
        `SELECT r.*,ST_AsGeoJSON(r.suggested_location)::jsonb AS suggested_location,f.name,reporter.full_name AS reporter_name ${from}
        ORDER BY CASE WHEN r.status IN ('PENDING','IN_REVIEW') THEN 0 ELSE 1 END,r.created_at DESC,r.id DESC LIMIT $3 OFFSET $4`,
        [status, search, limit, (page - 1) * limit],
      );
      return { items, total: count?.total || 0, page, limit };
    });
  }
  resolveReport(actor: string, id: string, body: unknown) {
    const o = object(body, [
      'status',
      'resolution_note',
      'expected_updated_at',
    ]);
    const expected = timestamp(o.expected_updated_at);
    if (!['IN_REVIEW', 'RESOLVED', 'DISMISSED'].includes(String(o.status)))
      throw new BadRequestException('Trạng thái xử lý không hợp lệ');
    const note =
      o.status === 'IN_REVIEW'
        ? null
        : text(o.resolution_note, 'Kết quả xử lý', 4000);
    return this.run(actor, async (m) => {
      const [r] = await m.query(
        'SELECT * FROM tourism_place_reports WHERE id=$1 FOR UPDATE',
        [id],
      );
      if (!r) throw new NotFoundException('Không có báo cáo');
      if (
        ['RESOLVED', 'DISMISSED'].includes(r.status) ||
        new Date(r.updated_at).toISOString() !== expected
      )
        throw new ConflictException('Báo cáo đã đổi hoặc đã kết thúc');
      const [updated] = await m.query(
        `UPDATE tourism_place_reports SET status=$2,assigned_to=$3,resolution_note=$4,updated_at=GREATEST(date_trunc('milliseconds',clock_timestamp()),updated_at+interval '1 millisecond'),resolved_at=CASE WHEN $2 IN ('RESOLVED','DISMISSED') THEN clock_timestamp() ELSE NULL END WHERE id=$1 RETURNING id,status,updated_at`,
        [id, o.status, actor, note],
      );
      return updated;
    });
  }
  async importPreview(actor: string, body: unknown) {
    const o = object(body, ['rows']);
    if (!Array.isArray(o.rows) || !o.rows.length || o.rows.length > 200)
      throw new BadRequestException('Mỗi lần nhập từ 1 đến 200 dòng');
    return this.run(actor, async (m) => {
      const rows = [];
      for (let i = 0; i < (o.rows as unknown[]).length; i++) {
        try {
          const row = object((o.rows as unknown[])[i], [
            'id',
            'profile',
            'category_ids',
            'media',
            'expected_updated_at',
          ]);
          let prior: any = null;
          if (row.id) prior = await this.read(m, uuid(row.id));
          const merged = {
            profile: {
              ...(prior?.profile ?? {}),
              ...((row.profile as Obj) ?? {}),
            },
            category_ids:
              row.category_ids ?? prior?.categories.map((c: any) => c.id) ?? [],
            media:
              row.media ??
              prior?.media.map((a: any) => ({
                id: a.id,
                url: a.url,
                caption: a.caption,
                credit: a.credit,
                usage_rights: a.usage_rights,
                source_url: a.source_url,
                sort_order: a.sort_order,
                is_cover: a.is_cover,
              })) ??
              [],
          };
          delete (merged.profile as Obj).place_id;
          const data = placeInput(
            prior
              ? {
                  ...merged,
                  expected_updated_at:
                    row.expected_updated_at ??
                    new Date(prior.updated_at).toISOString(),
                }
              : merged,
            actor,
            !!prior,
          );
          this.verification(
            actor,
            data.profile as Obj,
            prior?.profile.verification ?? [],
          );
          const ids = data.category_ids as string[];
          const cats = await m.query(
            'SELECT id,is_active FROM tourism_categories WHERE id=ANY($1::uuid[])',
            [ids],
          );
          if (
            cats.length !== ids.length ||
            cats.some(
              (c: any) =>
                !c.is_active &&
                !prior?.categories.some((a: any) => a.id === c.id),
            )
          )
            throw new BadRequestException(
              'Phân loại không tồn tại hoặc đã ngừng',
            );
          const matches = await m.query(
            'SELECT p.id,p.publication_status,f.name FROM tourism_places p JOIN tourism_place_profiles f ON f.place_id=p.id WHERE lower(f.name)=lower($1) LIMIT 10',
            [(data.profile as Obj).name],
          );
          rows.push({
            row: i + 1,
            id: prior?.id ?? null,
            data,
            matches,
            error: null,
          });
        } catch (e) {
          if (!(e instanceof HttpException)) throw e;
          rows.push({ row: i + 1, error: e.message });
        }
      }
      return { rows };
    });
  }
  async importApply(actor: string, body: unknown) {
    const o = object(body, ['rows']);
    if (!Array.isArray(o.rows) || !o.rows.length || o.rows.length > 200)
      throw new BadRequestException('Mỗi lần nhập từ 1 đến 200 dòng');
    const seen = new Set();
    const rows = o.rows.map((v) => {
      const x = object(v, ['id', 'data']);
      const id = x.id ? uuid(x.id) : null;
      if (id && seen.has(id))
        throw new BadRequestException('Một địa điểm chỉ cập nhật một lần');
      if (id) seen.add(id);
      return { id, data: placeInput(x.data, actor, !!id) };
    });
    const applied = await this.run(actor, async (m) => {
      const results = [];
      for (const row of rows) {
        let id = row.id;
        let published = false;
        let prior: any = null;
        if (id) {
          const p = await this.lock(m, id, row.data.expected_updated_at);
          published = p.publication_status === 'PUBLISHED';
          prior = await this.read(m, id);
        } else {
          const [dup] = await m.query(
            'SELECT place_id FROM tourism_place_profiles WHERE lower(name)=lower($1) AND location IS NOT NULL AND ST_DWithin(location::geography,ST_SetSRID(ST_GeomFromGeoJSON($2::text),4326)::geography,80)',
            [
              (row.data.profile as Obj).name,
              JSON.stringify((row.data.profile as Obj).location),
            ],
          );
          if (dup)
            throw new ConflictException(
              'Có địa điểm cùng tên; kiểm tra trùng trước khi tạo',
            );
          const [created] = await m.query(
            'INSERT INTO tourism_places(created_by,updated_by) VALUES($1,$1) RETURNING id',
            [actor],
          );
          id = created.id;
        }
        this.verification(
          actor,
          row.data.profile as Obj,
          prior?.profile.verification ?? [],
        );
        await this.writeProfile(m, id!, row.data.profile as Obj);
        await this.related(m, id!, row.data, actor);
        if (published) await this.publishable(m, id!);
        await this.touch(m, id!, actor);
        results.push({ id });
      }
      return { items: results, count: results.length };
    });
    for (const item of applied.items) {
      if (typeof item.id === 'string') {
        emitRagSyncEvent({
          sourceType: 'tourism',
          sourceId: item.id,
          action: 'upsert',
        });
      }
    }
    return applied;
  }
}

export function publicFeature(row: any) {
  const p = { ...row.profile };
  const location = p.location;
  delete p.location;
  delete p.place_id;
  p.verification = (p.verification ?? []).map((v: any) => ({
    field_name: v.field_name,
    verified_at: v.verified_at,
    evidence_reference: v.evidence_reference,
    note: v.note,
  }));
  const distanceMeters =
    typeof row.distance_meters === 'number' && Number.isFinite(row.distance_meters)
      ? row.distance_meters
      : null;
  return {
    type: 'Feature',
    id: row.id,
    geometry: location,
    properties: {
      ...p,
      ...(distanceMeters !== null
        ? {
            distance_meters: distanceMeters,
            distance_km: Math.round((distanceMeters / 1000) * 100) / 100,
          }
        : {}),
      categories: row.categories.map((c: any) => ({
        id: c.id,
        code: c.code,
        name: c.name,
      })),
      media: row.media.map((a: any) => ({
        id: a.id,
        url: a.url,
        caption: a.caption,
        credit: a.credit,
        usage_rights: a.usage_rights,
        source_url: a.source_url,
        sort_order: a.sort_order,
        is_cover: a.is_cover,
      })),
    },
  };
}
