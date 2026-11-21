/** Called only with the disposable DataSource created by auth-transactions-189. */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { FeedbackService } from '../../apps/api/dist/feedback/feedback.service.js';
export async function checkFeedback(db, customerId) {
  // Minimal isolated fixtures, not a rollout of the production migration.
  await db.query(`CREATE TABLE services(id uuid PRIMARY KEY,owner_id uuid REFERENCES users(id),name text);
    CREATE TABLE user_profiles(user_id uuid PRIMARY KEY REFERENCES users(id),full_name text);
    CREATE SCHEMA booking;
    CREATE TABLE booking.requests(id uuid PRIMARY KEY,data jsonb);
    CREATE TABLE booking.bookings(request_id uuid PRIMARY KEY,data jsonb);
    CREATE SCHEMA feedback;
    CREATE TABLE feedback.reviews(id uuid PRIMARY KEY,source_kind text,source_id uuid,service_id uuid REFERENCES services(id),reviewer_id uuid REFERENCES users(id),rating integer CHECK(rating BETWEEN 1 AND 5),comment text,hidden boolean DEFAULT false,data jsonb,created_at timestamptz DEFAULT clock_timestamp(),UNIQUE(source_kind,source_id));
    CREATE TABLE feedback.reports(id uuid PRIMARY KEY,source_kind text,source_id uuid,service_id uuid REFERENCES services(id),reporter_id uuid REFERENCES users(id),subject_id uuid REFERENCES users(id),status text,data jsonb,created_at timestamptz DEFAULT clock_timestamp(),UNIQUE(source_kind,source_id,reporter_id),CHECK(reporter_id<>subject_id));
    CREATE TABLE feedback.commands(actor_id uuid REFERENCES users(id),command_key text,payload text,result jsonb,created_at timestamptz DEFAULT clock_timestamp(),PRIMARY KEY(actor_id,command_key));
    CREATE TABLE feedback.audit(id uuid PRIMARY KEY,actor_id uuid REFERENCES users(id),review_id uuid REFERENCES feedback.reviews(id),data jsonb,created_at timestamptz DEFAULT clock_timestamp());`);
  const providerId=randomUUID(),adminId=randomUUID(),outsiderId=randomUUID(),serviceId=randomUUID(),sourceId=randomUUID();
  for(const [id,role] of [[providerId,'USER'],[adminId,'ADMIN'],[outsiderId,'USER']]) await db.query("INSERT INTO users(id,email,role,status) VALUES($1,$2,$3,'ACTIVE')",[id,`${id}@example.invalid`,role]);
  await db.query('INSERT INTO services VALUES($1,$2,$3)',[serviceId,providerId,'Isolated service']);
  await db.query('INSERT INTO booking.requests VALUES($1,$2)',[sourceId,{serviceId,customerId,status:'COMPLETED'}]);
  await db.query('INSERT INTO booking.bookings VALUES($1,$2)',[sourceId,{customerConfirmedAt:1,providerConfirmedAt:2,completedAt:3}]);
  const feedback=new FeedbackService(db);
  assert.deepEqual(await feedback.capabilities(customerId),{schemaReady:true});
  const input={sourceKind:'REQUEST',sourceId,rating:5,comment:'Dịch vụ kiểm thử cách ly'};
  await assert.rejects(feedback.review(outsiderId,'outsider-review',input));
  const race=await Promise.allSettled([feedback.review(customerId,'review-command-a',input),feedback.review(customerId,'review-command-b',input)]);
  assert.equal(race.filter(x=>x.status==='fulfilled').length,1);
  const index=race.findIndex(x=>x.status==='fulfilled');const review=race[index].value;
  assert.equal((await feedback.review(customerId,index===0?'review-command-a':'review-command-b',input)).id,review.id);
  await assert.rejects(feedback.moderate(providerId,review.id,{hidden:true,expectedHidden:false,reason:'Không được tự kiểm duyệt'}));
  await feedback.moderate(adminId,review.id,{hidden:true,expectedHidden:false,reason:'Lý do kiểm duyệt cách ly'});
  await assert.rejects(feedback.moderate(adminId,review.id,{hidden:true,expectedHidden:false,reason:'Trạng thái cũ cần bị từ chối'}));
  const report=await feedback.report(customerId,'report-command-a',{sourceKind:'REQUEST',sourceId,reason:'SERVICE_QUALITY',statement:'Nội dung phản ánh kiểm thử cách ly'});
  await assert.rejects(feedback.action(outsiderId,'outsider-respond',report.id,{type:'respond',expectedVersion:1,statement:'Người ngoài không được giải trình'}));
  const responded=await feedback.action(providerId,'respond-command-a',report.id,{type:'respond',expectedVersion:1,statement:'Nội dung giải trình kiểm thử cách ly'});
  const decided=await feedback.action(adminId,'decide-command-a',report.id,{type:'decide',expectedVersion:responded.version,statement:'Chưa có đủ bằng chứng kết luận',outcome:'INSUFFICIENT_EVIDENCE'});
  const appealed=await feedback.action(customerId,'appeal-command-a',report.id,{type:'appeal',expectedVersion:decided.version,statement:'Đề nghị xem xét lại bằng chứng'});
  const closed=await feedback.action(adminId,'close-command-a',report.id,{type:'reviewAppeal',expectedVersion:appealed.version,statement:'Đã xem xét lại toàn bộ bằng chứng',outcome:'INSUFFICIENT_EVIDENCE'});
  assert.equal(closed.status,'CLOSED');
  assert.equal((await db.query('SELECT count(*)::int AS n FROM feedback.audit'))[0].n,1);
  console.log('PASS: feedback DB eligibility, concurrent uniqueness, idempotency, moderation/stale state, report/respond/decide/appeal/close');
}
