import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { parseAccounts } from '../../acceptance/account-seed-159.mjs';

export const database = 'loca_report_demo';
export const postgres = 'loca-report-demo-pg';
export const redis = 'loca-report-demo-redis';
const source = 'loca-postgres';
const share = join(homedir(), '.local/share');

export function docker(args, input) {
  const result = execFileSync('docker', args, {
    input, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['pipe', 'pipe', 'pipe'],
  });
  return result.trimEnd();
}

export function roster() {
  const file = join(share, 'loca-controlled-accounts/user-table-2026-11-19.txt');
  if (statSync(file).mode & 0o077) throw Error('Danh sách tài khoản phải có quyền 0600.');
  const accounts = parseAccounts(readFileSync(file, 'utf8'), { normalizeEmails: true, expectedCount: null });
  if (!accounts.length) throw Error('Danh sách tài khoản trống.');
  if (accounts.some(account => !account.emailValid)) throw Error('Có địa chỉ đăng nhập chưa hợp lệ.');
  return accounts;
}

const literal = value => "'" + value.replaceAll("'", "''") + "'";
const emails = accounts => accounts.flatMap(a => [a.email, a.inputEmail]).map(x => literal(x.toLowerCase())).join(',');
const allowlist = accounts => `select id from public.users where lower(email) in (${emails(accounts)}) and deleted_at is null and status::text = 'ACTIVE'`;

export function readMain(sql) {
  return docker(['exec', '-i', source, 'sh', '-c',
    'PGOPTIONS="-c default_transaction_read_only=on" psql -XqAt -v VERBOSITY=verbose -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'], sql);
}

function writeDemo(sql) {
  docker(['exec', '-i', postgres, 'psql', '-Xq', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=verbose', '-U', 'postgres', '-d', database], sql);
}

export function snapshot(accounts) {
  const selectedUsers = allowlist(accounts);
  let stage = 'đối chiếu tài khoản';
  try {
    const userList = JSON.parse(readMain(`select coalesce(json_agg(json_build_object('id',id,'email',email)), '[]') from public.users where id in (${selectedUsers});`));
    const available = [];
    for (const account of accounts) {
      const matches = userList.filter(user => [account.email, account.inputEmail].includes(user.email.toLowerCase()));
      if (matches.length > 1) throw Error(`Không tìm thấy đúng một tài khoản cho vai trò ${account.label}.`);
      if (matches.length === 0) continue;
      account.userId = matches[0].id;
      account.email = matches[0].email;
      available.push(account);
    }
    const selectedServices = `select id from public.services where owner_id in (${selectedUsers}) and deleted_at is null`;
    const approvedPlaces = "select id from public.tourism_places where publication_status::text = 'PUBLISHED'";
    const reviewActor = column => `case when t.${column} in (${selectedUsers}) then t.${column} end`;
    const demoAdmin = available.find(a => a.kind === 'admin').userId;
    const catalogActor = column => `coalesce(${reviewActor(column)}, '${demoAdmin}'::uuid)`;
    const data = [
      ['public.users', `id in (${selectedUsers})`],
      ['public.user_profiles', `user_id in (${selectedUsers})`, { phone: 'null' }],
      ['public.user_security', `user_id in (${selectedUsers})`, { locked_by: reviewActor('locked_by'), last_login_at: 'null' }],
      ['public.service_categories'], ['public.service_types'], ['public.config_modules'], ['public.service_type_modules'],
      ['public.services', `id in (${selectedServices})`, { phone: 'null' }],
      ['public.service_profiles', `id in (select published_profile_id from public.services where id in (${selectedServices}))`, { phone: 'null', reviewed_by: reviewActor('reviewed_by') }],
      ['public.service_module_configs', `service_id in (${selectedServices})`],
      ['public.tourism_categories', 'true', { created_by: catalogActor('created_by'), updated_by: catalogActor('updated_by') }],
      ['public.tourism_places', `id in (${approvedPlaces})`, { created_by: catalogActor('created_by'), updated_by: catalogActor('updated_by') }],
      ['public.tourism_place_profiles', `place_id in (${approvedPlaces})`],
      ['public.tourism_place_categories', `place_id in (${approvedPlaces})`],
      ['public.tourism_media', `place_id in (${approvedPlaces})`, { created_by: catalogActor('created_by') }],
      ['booking.policy'],
      ['booking.capacity', `service_id in (${selectedServices})`],
    ];
    const dump = section => docker(['exec', source, 'sh', '-c',
      `pg_dump --schema-only --no-owner --no-privileges --schema=public --schema=booking --schema=connection_workflows --section=${section} -U "$POSTGRES_USER" -d "$POSTGRES_DB"`]);
    stage = 'chuẩn bị schema';
    writeDemo("CREATE EXTENSION IF NOT EXISTS postgis; CREATE EXTENSION IF NOT EXISTS pgcrypto; CREATE EXTENSION IF NOT EXISTS citext;");
    writeDemo(dump('pre-data').replace(/^CREATE SCHEMA public;$/m, ''));
    const projections = data.map(([table, where = 'true', replacements = {}]) => {
      const fields = Object.entries(replacements).flatMap(([name, value]) => [literal(name), value]);
      const expression = 'to_jsonb(t)' + (fields.length ? ` || jsonb_build_object(${fields.join(',')})` : '');
      return `select coalesce(jsonb_agg(${expression}), '[]') from ${table} t where ${where};`;
    });
    stage = 'đọc dữ liệu đã chọn';
    const lines = readMain(['BEGIN ISOLATION LEVEL REPEATABLE READ;', ...projections, 'COMMIT;'].join('\n')).split('\n');
    if (lines.length !== data.length) throw Error('Bản sao dữ liệu không đủ bảng.');
    stage = 'nạp bản sao';
    writeDemo(data.map(([table], i) => {
      const payload = Buffer.from(lines[i]).toString('base64');
      return `INSERT INTO ${table} SELECT * FROM jsonb_populate_recordset(NULL::${table},convert_from(decode('${payload}','base64'),'UTF8')::jsonb);`;
    }).join('\n'));
    stage = 'kiểm tra ràng buộc';
    writeDemo(dump('post-data'));
    stage = 'ghép dịch vụ với tài khoản';
    const services = JSON.parse(readMain(`select coalesce(json_agg(json_build_object('id',s.id,'owner',s.owner_id,'categorySlug',c.slug) order by s.created_at desc), '[]')
      from public.services s join public.service_types t on t.id=s.service_type_id join public.service_categories c on c.id=t.category_id
      where s.id in (${selectedServices}) and s.published_profile_id is not null and s.approval_status='APPROVED';`));
    const actors = available.flatMap(account => {
      const service = services.find(row => row.owner === account.userId);
      if (!account.waypoints.length || !service || account.kind !== 'provider') return [];
      return [{ ...account, categorySlug: service.categorySlug, serviceId: service.id, ...(account.vehicle !== 'boat' && { speedKmh: 36 }) }];
    });
    return { actors, accounts: available, unavailable: accounts.filter(a => !a.userId).map(a => a.label) };
  } catch (error) {
    const raw = String(error.stderr ?? '');
    const code = /ERROR: +([0-9A-Z]{5}):/.exec(raw)?.[1];
    const cause = error.message.startsWith('Không tìm thấy đúng một tài khoản') ? error.message : '';
    throw Error(`Ảnh chụp demo gặp lỗi tại bước ${stage}.${code ? ' SQLSTATE ' + code : ''} ${cause}`);
  }
}
