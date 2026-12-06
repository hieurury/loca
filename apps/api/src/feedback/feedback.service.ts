import { mediaType, verifyMedia } from './feedback-media.js';
import { emitRagSyncEvent } from '../ai/rag/rag-sync.events.js';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  Inject,
  Injectable,
  Optional,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { completedConnection, reportOptions, reportSelection } from './report-options.js';
import { DataSource, type EntityManager } from 'typeorm';
import { randomUUID, createHash } from 'node:crypto';
import { BookingPushService } from '../service-requests/booking-push.service.js';
import { reportDecisionNotices } from '../connections/connection-mobile-notices.js';
import {
  ConnectionError,
  reportAction,
  participantReport,
  text,
  uuid,
  type Report,
} from '../connections/connection.domain.js';
import {
  object,
  sourceKind,
  reviewInput,
  requireReviewer,
  reportReasons,
  type FeedbackSource,
  type SourceKind,
} from './feedback.domain.js';
@Injectable()
export class FeedbackService {
  constructor(
    @Inject(DataSource) private readonly db: DataSource,
    @Optional() @Inject(BookingPushService) private readonly push?: BookingPushService,
  ) {}
  private async ready(m: EntityManager) {
    return (
      (
        await m.query(
          "SELECT to_regclass('feedback.reviews') IS NOT NULL AND to_regclass('feedback.reports') IS NOT NULL AND to_regclass('feedback.commands') IS NOT NULL AND to_regclass('feedback.audit') IS NOT NULL AS ready",
        )
      )[0]?.ready === true
    );
  }
  private async actor(m: EntityManager, id: string, admin = false) {
    const [a] = await m.query(
      "SELECT id,role FROM users WHERE id=$1 AND status='ACTIVE' AND deleted_at IS NULL",
      [id],
    );
    if (!a || (admin && a.role !== 'ADMIN'))
      throw new ForbiddenException(
        admin ? 'Cần quyền quản trị' : 'Tài khoản không đủ điều kiện',
      );
    return { id: a.id, admin: a.role === 'ADMIN' };
  }
  private async run<T>(fn: (m: EntityManager) => Promise<T>): Promise<T> {
    try {
      return await this.db.transaction(async (m) => {
        await m.query("SET LOCAL lock_timeout='5s'");
        await m.query("SET LOCAL statement_timeout='10s'");
        if (!(await this.ready(m)))
          throw new ServiceUnavailableException(
            'Chức năng phản hồi chưa được kích hoạt; cần triển khai schema đã duyệt',
          );
        return fn(m);
      });
    } catch (e: any) {
      if (e instanceof ConnectionError)
        throw new HttpException(
          { message: e.message, code: e.code },
          { INVALID: 400, FORBIDDEN: 403, CONFLICT: 409, NOT_FOUND: 404 }[
            e.code
          ],
        );
      if (e.code === '23505')
        throw new ConflictException('Phản hồi cho phiên này đã tồn tại');
      if (['42P01', '3F000', '42703'].includes(e.code))
        throw new ServiceUnavailableException('Schema phản hồi chưa sẵn sàng');
      if (['55P03', '40001', '40P01', '57014'].includes(e.code))
        throw new ConflictException('Dữ liệu đang được cập nhật, hãy thử lại');
      throw e;
    }
  }
  async capabilities(actor: string) {
    return this.db.transaction(async (m) => {
      await this.actor(m, actor);
      return { schemaReady: await this.ready(m) };
    });
  }
  private async replay(
    m: EntityManager,
    actor: string,
    key: string,
    payload: unknown,
    fn: () => Promise<any>,
  ) {
    if (typeof key !== 'string' || !/^[A-Za-z0-9_.:-]{8,120}$/.test(key))
      throw new BadRequestException('Cần mã thao tác hợp lệ');
    await m.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [
      'feedback:' + actor,
    ]);
    const hash = createHash('sha256')
      .update(JSON.stringify(payload))
      .digest('hex');
    const [p] = await m.query(
      'SELECT payload,result FROM feedback.commands WHERE actor_id=$1 AND command_key=$2',
      [actor, key],
    );
    if (p) {
      if (
        p.result?.reporterId &&
        ![p.result.reporterId, p.result.subjectId].includes(actor) &&
        !(await this.actor(m, actor)).admin
      )
        throw new ForbiddenException('Không còn quyền xem báo cáo');
      if (p.payload !== hash)
        throw new ConflictException('Mã thao tác đã dùng');
      return p.result;
    }
    const result = await fn();
    await m.query(
      'INSERT INTO feedback.commands(actor_id,command_key,payload,result) VALUES($1,$2,$3,$4::jsonb)',
      [actor, key, hash, JSON.stringify(result)],
    );
    return result;
  }
  private async source(
    m: EntityManager,
    kind: SourceKind,
    id: string,
  ): Promise<FeedbackSource> {
    uuid(id, 'Phiên');
    let s: any;
    if (kind === 'REQUEST') {
      const [r] = await m.query(
        'SELECT r.data,b.data AS booking FROM booking.requests r LEFT JOIN booking.bookings b ON b.request_id=r.id WHERE r.id=$1',
        [id],
      );
      if (r) {
        const [service] = r.data.serviceId
          ? await m.query('SELECT owner_id,name,c.slug FROM services s LEFT JOIN (SELECT t.id,c.slug FROM service_types t JOIN service_categories c ON c.id=t.category_id) c ON c.id=s.service_type_id WHERE s.id=$1', [
              r.data.serviceId,
            ])
          : [];
        s = {
          customerId: r.data.customerId,
          providerId: service?.owner_id ?? null,
          serviceId: r.data.serviceId,
          serviceName: service?.name ?? 'Dịch vụ',
          categorySlug: service?.slug ?? null,
          status: r.data.status,
          completed:
            r.data.status === 'COMPLETED' &&
            !!r.booking?.customerConfirmedAt &&
            !!r.booking?.providerConfirmedAt &&
            !!r.booking?.completedAt,
        };
      }
    } else {
      const [r] = await m.query(
        'SELECT data FROM connection_workflows.sessions WHERE id=$1',
        [id],
      );
      if (r) {
        const [service] = r.data.serviceId
          ? await m.query('SELECT name,c.slug FROM services s LEFT JOIN (SELECT t.id,c.slug FROM service_types t JOIN service_categories c ON c.id=t.category_id) c ON c.id=s.service_type_id WHERE s.id=$1', [
              r.data.serviceId,
            ])
          : [];
        s = {
          customerId: r.data.customerId,
          providerId: r.data.providerId,
          serviceId: r.data.serviceId,
          serviceName: service?.name ?? 'Dịch vụ',
          categorySlug: service?.slug ?? null,
          status: r.data.status,
          completed: completedConnection(r.data),
        };
      }
    }
    if (!s) throw new NotFoundException('Không tìm thấy phiên');
    return { ...s, sourceKind: kind, sourceId: id };
  }
  async decisions(actor: string) {
    return this.run(async m => {
      await this.actor(m, actor);
      return m.query(`
        SELECT r.id, r.session_id AS "sourceId", r.kind AS "sourceKind",
          h.entry->>'outcome' AS outcome, h.entry->>'at' AS at,
          h.entry->>'type' AS type
        FROM (
          SELECT id, source_id AS session_id, 'REQUEST' AS kind, data
          FROM feedback.reports WHERE reporter_id=$1 OR subject_id=$1
          UNION ALL
          SELECT id, session_id, 'CONNECTION', data
          FROM connection_workflows.reports WHERE reporter_id=$1 OR subject_id=$1
        ) r
        CROSS JOIN LATERAL jsonb_array_elements(r.data->'history') h(entry)
        WHERE h.entry->>'type' IN ('decide','reviewAppeal')
        ORDER BY h.entry->>'at' DESC, r.id LIMIT 30
      `, [actor]);
    });
  }

  async upload(actor: string, purpose: unknown, file: Express.Multer.File | undefined) {
    if (purpose !== 'review' && purpose !== 'report') throw new BadRequestException('Mục đích tải tệp không hợp lệ');
    if (!file?.buffer?.length) throw new BadRequestException('Chưa chọn tệp');
    const mime = mediaType(file.buffer);
    return this.run(async m => {
      await this.actor(m, actor);
      await m.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', ['feedback-media:' + actor]);
      const [quota] = await m.query("SELECT count(*)::int AS count FROM feedback.media WHERE owner_id=$1 AND created_at > clock_timestamp()-interval '1 hour'", [actor]);
      if (quota.count >= 20) throw new HttpException('Đã đạt giới hạn tải tệp trong giờ này', 429);
      const id = randomUUID();
      await m.query('INSERT INTO feedback.media(id,owner_id,mime_type,purpose,bytes) VALUES($1,$2,$3,$4,$5)', [id, actor, mime, purpose, file.buffer]);
      return { reference: 'media:' + id };
    });
  }

  async media(id: string, actorId?: string) {
    return this.run(async m => {
      const ref = 'media:' + id;
      const actor = actorId ? await this.actor(m, actorId) : null;
      const [file] = await m.query(`SELECT mime_type,bytes FROM feedback.media WHERE id=$1 AND (
        EXISTS (SELECT 1 FROM feedback.reviews r JOIN services s ON s.id=r.service_id JOIN users u ON u.id=s.owner_id
          WHERE (r.data->'media') ? $2 AND NOT r.hidden AND s.deleted_at IS NULL AND s.approval_status='APPROVED'
          AND u.deleted_at IS NULL AND u.status='ACTIVE'
          AND (s.suspended_at IS NULL OR (s.suspended_until IS NOT NULL AND s.suspended_until<=clock_timestamp())))
        OR ($3::uuid IS NOT NULL AND (owner_id=$3
          OR ($4 AND EXISTS (SELECT 1 FROM feedback.reviews r WHERE (r.data->'media') ? $2))
          OR EXISTS (SELECT 1 FROM feedback.reports r WHERE (r.data->'evidence') ? $2
            AND ($4 OR r.reporter_id=$3 ))
          OR EXISTS (SELECT 1 FROM connection_workflows.reports r WHERE (r.data->'evidence') ? $2
            AND ($4 OR r.reporter_id=$3 )))))`,
        [id, ref, actorId ?? null, actor?.admin ?? false]);
      if (!file) throw new NotFoundException('Không tìm thấy tệp');
      return file as { mime_type: string; bytes: Buffer };
    });
  }

  async form(actor: string, kindValue: unknown, id: string) {
    const kind = sourceKind(kindValue);
    return this.run(async (m) => {
      await this.actor(m, actor);
      const s = await this.source(m, kind, id);
      if (![s.customerId, s.providerId].includes(actor) || !s.providerId || !s.serviceId || s.customerId === s.providerId)
        throw new ForbiddenException('Bạn không thuộc phiên');
      if (!s.completed) throw new ConflictException('Kết nối chưa hoàn tất');
      const customer = s.customerId === actor;
      const subjectId = customer ? s.providerId : s.customerId;
      const [person] = await m.query('SELECT full_name FROM user_profiles WHERE user_id=$1', [subjectId]);
      const review = customer ? await this.latestReview(m, s.serviceId, actor) : undefined;
      const own = kind === 'REQUEST'
        ? await m.query('SELECT reporter_id FROM feedback.reports WHERE source_kind=$1 AND source_id=$2 AND (reporter_id=$3 OR (subject_id=$3 AND status<>\'OPEN\'))', [kind, id, actor])
        : await m.query('SELECT reporter_id FROM connection_workflows.reports WHERE session_id=$1 AND (reporter_id=$2 OR (subject_id=$2 AND status<>\'OPEN\'))', [id, actor]);
      return {
        serviceName: s.serviceName, subjectId, subjectName: person?.full_name || (customer ? 'Chủ dịch vụ' : 'Khách hàng'),
        canReview: customer,
        review: this.reviewDraft(review),
        canReport: !own.some((row: { reporter_id: string }) => row.reporter_id === actor), canTrackReport: own.length > 0,
        targets: [customer ? 'SERVICE' : 'ACCOUNT'].map(target => ({
          target, reasons: reportOptions(s.categorySlug ?? null, customer, target),
        })),
      };
    });
  }

  async review(actor: string, key: string, input: unknown) {
    const b = reviewInput(input);
    const saved = await this.run(async (m) => {
      await this.actor(m, actor);
      return this.replay(
        m,
        actor,
        key,
        { action: 'review', ...b },
        async () => {
          let s: FeedbackSource | {
            sourceKind: 'SERVICE'; sourceId: string; serviceId: string; serviceName: string; providerId: string;
          };
          if (b.sourceKind === 'SERVICE') {
            const [schema] = await m.query("SELECT to_regclass('feedback.reviews_direct_unique') IS NOT NULL AS ready");
            if (!schema?.ready) throw new ServiceUnavailableException('Đánh giá trực tiếp chưa được kích hoạt');
            const id = uuid(b.sourceId, 'Dịch vụ');
            const service = await this.reviewableService(m, id);
            if (service.ownerId === actor) throw new ForbiddenException('Bạn không thể đánh giá dịch vụ của mình');
            s = { sourceKind: 'SERVICE', sourceId: id, serviceId: id, serviceName: service.name, providerId: service.ownerId };
          } else {
            s = await this.source(m, b.sourceKind, b.sourceId);
            requireReviewer(s, actor);
          }
          const prior = await this.latestReview(m, s.serviceId!, actor, true);
          if (prior) {
            const updated = {
              ...prior.data,
              rating: b.rating,
              comment: b.comment,
              media: b.media === undefined
                ? prior.data.media ?? []
                : await verifyMedia(m, actor, b.media, 'review'),
              updatedAt: new Date().toISOString(),
            };
            await m.query(
              'UPDATE feedback.reviews SET rating=$2,comment=$3,data=$4::jsonb WHERE id=$1',
              [prior.id, updated.rating, updated.comment, JSON.stringify(updated)],
            );
            return updated;
          }
          const review = {
            id: randomUUID(),
            ...s,
            reviewerId: actor,
            rating: b.rating,
            media: await verifyMedia(m, actor, b.media ?? [], "review"),
            comment: b.comment,
            createdAt: new Date().toISOString(),
            hidden: false,
            verified: s.sourceKind !== 'SERVICE',
          };
          await m.query(
            'INSERT INTO feedback.reviews(id,source_kind,source_id,service_id,reviewer_id,rating,comment,data) VALUES($1,$2,$3,$4,$5,$6,$7,$8::jsonb)',
            [
              review.id,
              s.sourceKind,
              s.sourceId,
              s.serviceId,
              actor,
              b.rating,
              b.comment,
              JSON.stringify(review),
            ],
          );
          return review;
        },
      );
    });
    if (saved && typeof saved.serviceId === 'string') {
      emitRagSyncEvent({
        sourceType: 'service',
        sourceId: saved.serviceId,
        action: 'upsert',
      });
    }
    return saved;
  }
  async report(actor: string, key: string, input: unknown) {
    const b = object(input, [
      'sourceKind',
      'sourceId',
      'reason',
      'target',
      'statement',
      'evidence',
    ]);
    const kind = sourceKind(b.sourceKind);
    if (kind === 'CONNECTION')
      throw new BadRequestException(
        'Báo cáo đặt trước/lấy hộ được xử lý tại Kết nối địa phương',
      );
    if (b.target === undefined && !reportReasons.includes(b.reason))
      throw new BadRequestException('Lý do báo cáo không hợp lệ');
    const statement = b.target !== undefined && b.reason !== 'OTHER' && !b.statement
      ? '' : feedbackText(b.statement, 'Nội dung', 5000);
    if ((b.target === undefined || b.reason === 'OTHER') && statement.length < 10)
      throw new BadRequestException('Nội dung cần ít nhất 10 ký tự');
    const evidence = b.evidence ?? [];
    if (!Array.isArray(evidence) || evidence.length > 10)
      throw new BadRequestException('Tối đa 10 bằng chứng');
    const references = evidence.map((v) => feedbackText(v, 'Bằng chứng', 2000));
    return this.run(async (m) => {
      await this.actor(m, actor);
      return this.replay(
        m,
        actor,
        key,
        { action: 'report', ...b },
        async () => {
          const s = await this.source(m, kind, b.sourceId);
          if (
            ![s.customerId, s.providerId].includes(actor) ||
            !s.providerId ||
            !s.serviceId ||
            s.customerId === s.providerId
          )
            throw new ForbiddenException(
              'Chỉ người tham gia được báo cáo đối tác trong phiên',
            );
          if (!s.completed) throw new ConflictException('Chỉ báo cáo sau khi kết nối hoàn tất');
          const customer = actor === s.customerId;
          const selection = b.target === undefined
            ? { target: customer ? 'SERVICE' : 'ACCOUNT', reason: b.reason }
            : reportSelection(s.categorySlug ?? null, customer, b.target, b.reason);
          const [prior] = await m.query(
            'SELECT id FROM feedback.reports WHERE source_kind=$1 AND source_id=$2 AND reporter_id=$3',
            [kind, s.sourceId, actor],
          );
          if (prior)
            throw new ConflictException(
              'Bạn đã báo cáo phiên này; hãy theo dõi hoặc kháng cáo báo cáo hiện có',
            );
          const [rate] = await m.query(
            "SELECT count(*)::int AS count FROM feedback.reports WHERE reporter_id=$1 AND created_at>clock_timestamp()-interval '1 hour'",
            [actor],
          );
          if (rate.count >= 10)
            throw new BadRequestException(
              'Bạn đã gửi nhiều báo cáo, vui lòng thử lại sau',
            );
          const subjectId =
            actor === s.customerId ? s.providerId : s.customerId;
          const names = await m.query(
            'SELECT u.id,p.full_name FROM users u LEFT JOIN user_profiles p ON p.user_id=u.id WHERE u.id=ANY($1::uuid[])',
            [[actor, subjectId]],
          );
          const report = {
            id: randomUUID(),
            sessionId: s.sourceId,
            ...s,
            sourceStatus: s.status,
            reporterId: actor,
            subjectId,
            reporterName:
              names.find((n: any) => n.id === actor)?.full_name ?? 'Người dùng',
            subjectName:
              names.find((n: any) => n.id === subjectId)?.full_name ??
              'Người dùng',
            status: 'OPEN',
            version: 1,
            ...selection,
            statement: statement || ('reasonLabel' in selection ? selection.reasonLabel! : b.reason),
            evidence: b.target === undefined ? references.filter(ref => !ref.startsWith('media:')) : await verifyMedia(m, actor, references, "report"),
            createdAt: new Date().toISOString(),
            history: [],
          };
          await m.query(
            'INSERT INTO feedback.reports(id,source_kind,source_id,service_id,reporter_id,subject_id,status,data) VALUES($1,$2,$3,$4,$5,$6,$7,$8::jsonb)',
            [
              report.id,
              kind,
              s.sourceId,
              s.serviceId,
              actor,
              subjectId,
              report.status,
              JSON.stringify(report),
            ],
          );
          return report;
        },
      );
    });
  }
  async action(actor: string, key: string, id: string, input: unknown) {
    const b = object(input, [
      'type',
      'expectedVersion',
      'statement',
      'outcome',
      'sanction',
    ]);
    const statement = feedbackText(b.statement, 'Nội dung', 5000);
    if (statement.length < 10)
      throw new BadRequestException('Nội dung cần ít nhất 10 ký tự');
    b.statement = statement;
    let queued = false;
    const response = await this.run(async (m) => {
      const a = await this.actor(m, actor);
      const result = await this.replay(
        m,
        actor,
        key,
        { action: 'reportAction', id, ...b },
        async () => {
          const [row] = await m.query(
            'SELECT data FROM feedback.reports WHERE id=$1 FOR UPDATE',
            [id],
          );
          if (!row) throw new NotFoundException('Không tìm thấy báo cáo');
          const updated = reportAction(row.data as Report, b, {
            actor: a,
            now: new Date().toISOString(),
          });
          await m.query(
            'UPDATE feedback.reports SET status=$2,data=$3::jsonb WHERE id=$1',
            [id, updated.status, JSON.stringify(updated)],
          );
          if (this.push) queued = await this.push.enqueue(m, [],
            reportDecisionNotices(updated, updated.sessionId,
              'feedback_request', String(b.type), actor, new Date().toISOString()));
          return updated;
        },
      );
      return a.admin && ![result.reporterId, result.subjectId].includes(actor) ? result : participantReport(result, actor);
    });
    if (queued) void this.push?.flush();
    return response;
  }
  async mine(actor: string, input: Record<string, unknown> = {}) {
    const { page, limit, offset } = this.page(input);
    return this.run(async (m) => {
      await this.actor(m, actor);
      const reviews = (
        await m.query(
          'SELECT data FROM feedback.reviews WHERE reviewer_id=$1 ORDER BY created_at DESC,id LIMIT $2 OFFSET $3',
          [actor, limit, offset],
        )
      ).map((r: any) => r.data);
      const reports = (
        await m.query(
          "SELECT data FROM feedback.reports WHERE (reporter_id=$1 OR (subject_id=$1 AND status<>'OPEN')) AND ($4::uuid IS NULL OR source_id=$4) ORDER BY created_at DESC,id LIMIT $2 OFFSET $3",
          [actor, limit, offset, input.sourceKind === 'REQUEST' ? uuid(input.sourceId, 'Phiên') : null],
        )
      ).map((r: any) => r.data);
      const requestedKind =
        input.sourceKind === undefined ? null : sourceKind(input.sourceKind);
      const requestedId =
        input.sourceId === undefined ? null : uuid(input.sourceId, 'Phiên');
      if ((requestedKind === null) !== (requestedId === null))
        throw new BadRequestException('Cần cả loại và mã phiên');
      const sourceQuery = `SELECT 'REQUEST' AS kind,id,to_timestamp((data->>'createdAt')::double precision/1000) AS source_created_at FROM booking.requests WHERE data->>'customerId'=$1 OR data->>'serviceId' IN (SELECT id::text FROM services WHERE owner_id=$1::uuid) UNION ALL SELECT 'CONNECTION' AS kind,id,created_at AS source_created_at FROM connection_workflows.sessions WHERE data->>'customerId'=$1 OR data->>'providerId'=$1`;
      const refs = await m.query(
        `SELECT * FROM (${sourceQuery}) sources ORDER BY source_created_at DESC,id DESC LIMIT $2 OFFSET $3`,
        [actor, limit, offset],
      );
      if (requestedKind && requestedId) {
        const selected = await this.source(m, requestedKind, requestedId);
        if (![selected.customerId, selected.providerId].includes(actor))
          throw new ForbiddenException('Không thuộc phiên');
        refs.splice(0, refs.length, { kind: requestedKind, id: requestedId });
      }
      const eligibility = [];
      for (const ref of refs) {
        const s = await this.source(m, ref.kind, ref.id);
        let canReview = true,
          reviewReason = '';
        try {
          requireReviewer(s, actor);
        } catch (e: any) {
          canReview = false;
          reviewReason = e.message;
        }
        const existing = canReview && s.serviceId ? await this.latestReview(m, s.serviceId, actor) : undefined;
        eligibility.push({
          ...s,
          canReview,
          reviewReason,
          reviewId: existing?.id ?? null,
          canReport:
            s.completed && s.sourceKind === 'REQUEST' &&
            !!s.providerId &&
            s.customerId !== s.providerId,
          reportPath:
            s.sourceKind === 'CONNECTION'
              ? '/local-connections?sessionId=' + s.sourceId
              : null,
          reportReason:
            s.sourceKind === 'CONNECTION'
              ? 'Gửi và theo dõi báo cáo tại Kết nối địa phương'
              : null,
        });
      }
      const [sources] = await m.query(
        `SELECT count(*)::int AS count FROM (${sourceQuery}) sources`,
        [actor],
      );
      const [reviewCount] = await m.query(
        'SELECT count(*)::int AS count FROM feedback.reviews WHERE reviewer_id=$1',
        [actor],
      );
      const [reportCount] = await m.query(
        "SELECT count(*)::int AS count FROM feedback.reports WHERE (reporter_id=$1 OR (subject_id=$1 AND status<>'OPEN')) AND ($2::uuid IS NULL OR source_id=$2)",
        [actor, requestedKind === 'REQUEST' ? requestedId : null],
      );
      return {
        eligibility,
        reviews,
        reports: reports.map((report: Report) => participantReport(report, actor)),
        pagination: {
          page,
          limit,
          eligibilityTotal: sources.count,
          reviewsTotal: reviewCount.count,
          reportsTotal: reportCount.count,
        },
      };
    });
  }
  private page(input: Record<string, unknown> = {}) {
    const page = Number(input.page ?? 1),
      limit = Number(input.limit ?? 50);
    if (
      !Number.isInteger(page) ||
      page < 1 ||
      page > 100000 ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 100
    )
      throw new BadRequestException('Phân trang không hợp lệ');
    return { page, limit, offset: (page - 1) * limit };
  }
  async admin(actor: string, input: Record<string, unknown> = {}) {
    const { page, limit, offset } = this.page(input),
      q = typeof input.q === 'string' ? input.q.trim() : '';
    if (q.length > 200) throw new BadRequestException('Từ khóa quá dài');
    const rating=input.rating===undefined||input.rating===''?null:Number(input.rating);
    if(rating!==null&&(!Number.isInteger(rating)||rating<1||rating>5))throw new BadRequestException('Số sao không hợp lệ');
    const reviewSource=String(input.reviewSource??'');
    if(reviewSource&&!['REQUEST','CONNECTION','SERVICE'].includes(reviewSource))throw new BadRequestException('Nguồn đánh giá không hợp lệ');
    const hidden = String(input.hidden ?? '');
    if (hidden && !['true', 'false'].includes(hidden))
      throw new BadRequestException('Bộ lọc hiển thị không hợp lệ');
    const status = String(input.status ?? '');
    if (status && !['OPEN', 'DECIDED', 'APPEALED', 'CLOSED'].includes(status))
      throw new BadRequestException('Trạng thái không hợp lệ');
    return this.run(async (m) => {
      await this.actor(m, actor, true);
      const reportFilter =
        "($1='' OR status=$1) AND ($2='' OR concat(data->>'serviceName',' ',data->>'statement',' ',data->>'reporterName',' ',data->>'subjectName') ILIKE '%' || $2 || '%')";
      const reviewFilter =
        "($1='' OR concat(data->>'serviceName',' ',comment) ILIKE '%' || $1 || '%') AND ($2='' OR hidden=($2='true')) AND ($3::int IS NULL OR rating=$3::int) AND ($4='' OR source_kind=$4)";
      const reports = await m.query(
        `SELECT data FROM feedback.reports WHERE ${reportFilter} ORDER BY CASE WHEN status IN ('OPEN','APPEALED') THEN 0 ELSE 1 END,created_at DESC,id LIMIT $3 OFFSET $4`,
        [status, q, limit, offset],
      );
      const reviews = await m.query(
        `SELECT data FROM feedback.reviews WHERE ${reviewFilter} ORDER BY created_at DESC,id LIMIT $5 OFFSET $6`,
        [q, hidden, rating, reviewSource, limit, offset],
      );
      const [reportCount] = await m.query(
        `SELECT count(*)::int AS count FROM feedback.reports WHERE ${reportFilter}`,
        [status, q],
      );
      const [reviewCount] = await m.query(
        `SELECT count(*)::int AS count FROM feedback.reviews WHERE ${reviewFilter}`,
        [q, hidden, rating, reviewSource],
      );
      return {
        reviews: await Promise.all(
          reviews.map(async (r: any) => ({
            ...r.data,
            moderationHistory: (
              await m.query(
                'SELECT actor_id AS "actorId",data,created_at AS "createdAt" FROM feedback.audit WHERE review_id=$1 ORDER BY created_at,id',
                [r.data.id],
              )
            ).map((a: any) => ({
              ...a.data,
              actorId: a.actorId,
              createdAt: a.createdAt,
            })),
          })),
        ),
        reports: reports.map((r: any) => r.data),
        pagination: {
          page,
          limit,
          reportsTotal: reportCount.count,
          reviewsTotal: reviewCount.count,
        },
      };
    });
  }
  async moderate(actor: string, id: string, input: unknown) {
    const b = object(input, ['hidden', 'expectedHidden', 'reason']);
    if (typeof b.hidden !== 'boolean' || typeof b.expectedHidden !== 'boolean')
      throw new BadRequestException('Trạng thái không hợp lệ');
    const reason = feedbackText(b.reason, 'Lý do', 2000);
    if (reason.length < 10)
      throw new BadRequestException('Lý do cần ít nhất 10 ký tự');
    const result = await this.run(async (m) => {
      await this.actor(m, actor, true);
      const [row] = await m.query(
        'SELECT data FROM feedback.reviews WHERE id=$1 FOR UPDATE',
        [id],
      );
      if (!row) throw new NotFoundException('Không tìm thấy đánh giá');
      if (row.data.reviewerId === actor || row.data.providerId === actor)
        throw new ForbiddenException(
          'Không tự kiểm duyệt đánh giá liên quan đến mình',
        );
      if (row.data.hidden !== b.expectedHidden || b.hidden === b.expectedHidden)
        throw new ConflictException('Đánh giá đã thay đổi, hãy tải lại');
      const updated = { ...row.data, hidden: b.hidden };
      await m.query(
        'UPDATE feedback.reviews SET hidden=$2,data=$3::jsonb WHERE id=$1',
        [id, b.hidden, JSON.stringify(updated)],
      );
      await m.query(
        'INSERT INTO feedback.audit(id,actor_id,review_id,data) VALUES($1,$2,$3,$4::jsonb)',
        [
          randomUUID(),
          actor,
          id,
          JSON.stringify({
            hidden: b.hidden,
            reason,
            at: new Date().toISOString(),
          }),
        ],
      );
      return updated;
    });
    if (result && typeof result.serviceId === 'string') {
      emitRagSyncEvent({
        sourceType: 'service',
        sourceId: result.serviceId,
        action: 'upsert',
      });
    }
    return result;
  }
  private async reviewableService(m: EntityManager, serviceId: string) {
    const [service] = await m.query(
      `SELECT s.name, s.owner_id AS "ownerId" FROM services s JOIN users u ON u.id=s.owner_id
       WHERE s.id=$1 AND s.deleted_at IS NULL AND s.approval_status='APPROVED'
       AND u.deleted_at IS NULL AND u.status='ACTIVE'
       AND (s.suspended_at IS NULL OR (s.suspended_until IS NOT NULL AND s.suspended_until<=clock_timestamp()))`,
      [serviceId],
    );
    if (!service) throw new NotFoundException('Không tìm thấy dịch vụ');
    return service;
  }
  private async latestReview(m: EntityManager, serviceId: string, actor: string, lock = false) {
    const [review] = await m.query(
      `SELECT id, rating, comment, data FROM feedback.reviews
       WHERE service_id=$1 AND reviewer_id=$2 ORDER BY created_at DESC, id LIMIT 1
       ${lock ? 'FOR UPDATE' : ''}`, [serviceId, actor],
    );
    return review;
  }
  private reviewDraft(review?: { rating: number; comment: string }) {
    return review ? { rating: review.rating, comment: review.comment } : null;
  }
  async ownReview(actor: string, serviceId: string) {
    return this.run(async (m) => {
      await this.actor(m, actor);
      await this.reviewableService(m, serviceId);
      const review = await this.latestReview(m, serviceId, actor);
      return { review: this.reviewDraft(review) };
    });
  }
  async publicReviews(serviceId: string, input: Record<string, unknown> = {}) {
    const { page, limit, offset } = this.page(input);
    return this.run(async (m) => {
      await this.reviewableService(m, serviceId);
      const [schema] = await m.query("SELECT to_regclass('feedback.reviews_direct_unique') IS NOT NULL AS ready");
      const latest = `SELECT DISTINCT ON (reviewer_id) * FROM feedback.reviews
                      WHERE service_id=$1 ORDER BY reviewer_id, created_at DESC, id`;
      const reviews = await m.query(
        `SELECT r.id, r.rating, r.comment, r.data->'media' AS media,
                r.created_at AS "createdAt", r.source_kind<>'SERVICE' AS verified,
                p.full_name AS "reviewerName", p.avatar_url AS "reviewerAvatarUrl"
         FROM (${latest}) r
         LEFT JOIN public.users u ON u.id=r.reviewer_id AND u.deleted_at IS NULL
         LEFT JOIN public.user_profiles p ON p.user_id=u.id
         WHERE NOT r.hidden
         ORDER BY r.created_at DESC, r.id LIMIT $2 OFFSET $3`,
        [serviceId, limit, offset],
      );
      const [summary] = await m.query(
        `SELECT count(*)::int AS count,coalesce(round(avg(rating),1),0)::float8 AS average FROM (${latest}) r WHERE NOT r.hidden`,
        [serviceId],
      );
      return {
        reviews,
        summary,
        directReviewEnabled: schema?.ready === true,
        pagination: { page, limit, total: summary.count },
      };
    });
  }

  async publicReviewSummariesByServiceIds(
    serviceIds: readonly string[],
  ): Promise<
    Record<
      string,
      {
        count: number;
        average: number;
        verifiedCount: number;
        verifiedAverage: number;
      }
    >
  > {
    const unique = [...new Set(serviceIds.filter((id) => typeof id === 'string' && id.trim().length > 0))];
    if (!unique.length) return {};
    return this.run(async (m) => {
      const rows = (await m.query(
        `WITH latest AS (
           SELECT DISTINCT ON (service_id, reviewer_id)
             service_id, rating, hidden, source_kind
           FROM feedback.reviews
           WHERE service_id = ANY($1::uuid[])
           ORDER BY service_id, reviewer_id, created_at DESC, id
         )
         SELECT
           service_id AS "serviceId",
           COUNT(*)::int AS count,
           COALESCE(ROUND(AVG(rating), 1), 0)::float8 AS average,
           COUNT(*) FILTER (WHERE source_kind <> 'SERVICE')::int AS "verifiedCount",
           COALESCE(ROUND(AVG(rating) FILTER (WHERE source_kind <> 'SERVICE'), 1), 0)::float8 AS "verifiedAverage"
         FROM latest
         WHERE NOT hidden
         GROUP BY service_id`,
        [unique],
      )) as Array<{
        serviceId: string;
        count: number;
        average: number;
        verifiedCount: number;
        verifiedAverage: number;
      }>;
      const out: Record<
        string,
        {
          count: number;
          average: number;
          verifiedCount: number;
          verifiedAverage: number;
        }
      > = {};
      for (const r of rows) {
        out[r.serviceId] = {
          count: Number(r.count ?? 0),
          average: Number(r.average ?? 0),
          verifiedCount: Number(r.verifiedCount ?? 0),
          verifiedAverage: Number(r.verifiedAverage ?? 0),
        };
      }
      return out;
    });
  }

  async publicReviewsAnalytics(serviceId: string) {
    return this.run(async (m) => {
      await this.reviewableService(m, serviceId);
      const latestCte = `WITH latest AS (
        SELECT DISTINCT ON (reviewer_id) *
        FROM feedback.reviews
        WHERE service_id = $1
        ORDER BY reviewer_id, created_at DESC, id
      ), visible AS (
        SELECT r.id, r.rating, r.comment, r.created_at,
               (r.source_kind <> 'SERVICE') AS verified,
               p.full_name AS reviewer_name
        FROM latest r
        LEFT JOIN public.users u ON u.id = r.reviewer_id AND u.deleted_at IS NULL
        LEFT JOIN public.user_profiles p ON p.user_id = u.id
        WHERE NOT r.hidden
      )`;

      const [agg] = (await m.query(
        `${latestCte}
         SELECT
           COUNT(*)::int AS count,
           COALESCE(ROUND(AVG(rating), 1), 0)::float8 AS average,
           COUNT(*) FILTER (WHERE verified)::int AS "verifiedCount",
           COALESCE(ROUND(AVG(rating) FILTER (WHERE verified), 1), 0)::float8 AS "verifiedAverage",
           COUNT(*) FILTER (WHERE NOT verified)::int AS "unverifiedCount",
           COALESCE(ROUND(AVG(rating) FILTER (WHERE NOT verified), 1), 0)::float8 AS "unverifiedAverage",
           COUNT(*) FILTER (WHERE rating = 5)::int AS s5,
           COUNT(*) FILTER (WHERE rating = 4)::int AS s4,
           COUNT(*) FILTER (WHERE rating = 3)::int AS s3,
           COUNT(*) FILTER (WHERE rating = 2)::int AS s2,
           COUNT(*) FILTER (WHERE rating = 1)::int AS s1
         FROM visible`,
        [serviceId],
      )) as Array<Record<string, unknown>>;

      const sampled = (await m.query(
        `${latestCte},
         bucketed AS (
           SELECT
             id, rating, comment, created_at AS "createdAt", verified,
             reviewer_name AS "reviewerName",
             CASE
               WHEN rating >= 4 THEN 'positive'
               WHEN rating = 3 THEN 'neutral'
               ELSE 'critical'
             END AS sentiment,
             ROW_NUMBER() OVER (
               PARTITION BY CASE
                 WHEN rating >= 4 THEN 'positive'
                 WHEN rating = 3 THEN 'neutral'
                 ELSE 'critical'
               END
               ORDER BY verified DESC,
                        (COALESCE(LENGTH(TRIM(comment)), 0) > 0) DESC,
                        created_at DESC,
                        id
             ) AS rn
           FROM visible
         )
         SELECT id, rating, comment, "createdAt", verified, "reviewerName", sentiment
         FROM bucketed
         WHERE (sentiment = 'positive' AND rn <= 5)
            OR (sentiment = 'neutral' AND rn <= 3)
            OR (sentiment = 'critical' AND rn <= 4)
         ORDER BY verified DESC, "createdAt" DESC, id`,
        [serviceId],
      )) as Array<{
        id: string;
        rating: number;
        comment: string | null;
        createdAt: Date | string;
        verified: boolean;
        reviewerName: string | null;
        sentiment: 'positive' | 'neutral' | 'critical';
      }>;

      const count = Number(agg?.count ?? 0);
      const average = Number(agg?.average ?? 0);
      const verifiedCount = Number(agg?.verifiedCount ?? 0);
      const verifiedAverage = Number(agg?.verifiedAverage ?? 0);
      const unverifiedCount = Number(agg?.unverifiedCount ?? 0);
      const unverifiedAverage = Number(agg?.unverifiedAverage ?? 0);

      let discrepancyWarning: string | null = null;
      if (verifiedCount >= 2 && unverifiedCount >= 2) {
        const diff = verifiedAverage - unverifiedAverage;
        if (diff >= 1.2) {
          discrepancyWarning = `Đánh giá đã xác thực từ kết nối thực tế (${verifiedAverage.toFixed(1)}★ / ${verifiedCount} lượt) cao hơn đáng kể so với đánh giá trực tiếp chưa qua kết nối (${unverifiedAverage.toFixed(1)}★ / ${unverifiedCount} lượt). Nên ưu tiên tham khảo nhận xét đã xác thực.`;
        } else if (diff <= -1.2) {
          discrepancyWarning = `Đánh giá trực tiếp (${unverifiedAverage.toFixed(1)}★ / ${unverifiedCount} lượt) cao hơn đáng kể so với đánh giá đã xác thực từ kết nối (${verifiedAverage.toFixed(1)}★ / ${verifiedCount} lượt). Nên xem kỹ các nhận xét đã xác thực.`;
        }
      }

      return {
        summary: {
          count,
          average,
          verifiedCount,
          verifiedAverage,
          unverifiedCount,
          unverifiedAverage,
          distribution: {
            5: Number(agg?.s5 ?? 0),
            4: Number(agg?.s4 ?? 0),
            3: Number(agg?.s3 ?? 0),
            2: Number(agg?.s2 ?? 0),
            1: Number(agg?.s1 ?? 0),
          },
          discrepancyWarning,
        },
        samples: sampled.map((r) => ({
          id: r.id,
          rating: Number(r.rating ?? 0),
          comment: r.comment ?? null,
          verified: Boolean(r.verified),
          reviewerName: r.reviewerName ?? null,
          sentiment: r.sentiment,
          createdAt:
            r.createdAt instanceof Date
              ? r.createdAt.toISOString()
              : String(r.createdAt ?? ''),
        })),
      };
    });
  }
}

function feedbackText(value: unknown, label: string, max: number): string {
  try {
    return text(value, label, max);
  } catch (error) {
    if (error instanceof ConnectionError)
      throw new BadRequestException(error.message);
    throw error;
  }
}
