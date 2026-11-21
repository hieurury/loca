import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { resolve } from 'node:path';
import { readMain, roster } from './snapshot.mjs';

const accounts = roster();
const allow = new Set(accounts.flatMap(a => [a.email, a.inputEmail]));
const receipts = resolve(homedir(), '.local/share/loca-acceptance-accounts');
const candidates = new Map();
const provenance = [
  ['Task121', '20261020T150044301Z/accounts.json'],
  ['Task121 admin', '20261020T150044301Z/admin-task121.json'],
  ['Task162', 'task162/customer.json'],
  ['Task165', 'task165/accounts.json'],
];
for (const [label, file] of provenance) {
  let receipt;
  try { receipt = JSON.parse(readFileSync(resolve(receipts, file), 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') continue; throw error; }
  for (const row of receipt.accounts ?? [receipt]) {
    const email = row.email?.toLowerCase();
    if (!email || allow.has(email)) continue;
    candidates.set(email, { label, id: row.userId ?? row.id });
  }
}

const quote = value => "'" + value.replaceAll("'", "''") + "'";
const list = [...candidates.keys()].map(quote).join(',') || 'NULL';
const rows = JSON.parse(readMain(`SELECT coalesce(json_agg(u), '[]') FROM (
  SELECT id, email, role, deleted_at is not null as deleted
  FROM public.users WHERE lower(email) IN (${list})
) u;`));

const referenceColumns = JSON.parse(readMain(`SELECT json_agg(format('%I.%I.%I',table_schema,table_name,column_name))
FROM information_schema.columns
WHERE table_schema IN ('public','booking','connection_workflows','feedback')
  AND udt_name='uuid' AND column_name IN ('user_id','owner_id','customer_id','provider_id','actor_id','requester_id',
  'reporter_id','subject_id','reviewed_by','admin_id','created_by','updated_by','assigned_to','locked_by');`));
const records = rows.map(row => {
  const candidate = candidates.get(row.email.toLowerCase());
  const references = referenceColumns.map(name => {
    const i = name.lastIndexOf('.');
    return `SELECT ${quote(name)} as reference, count(*) as count FROM ${name.slice(0, i)} WHERE ${name.slice(i+1)}=${quote(row.id)}::uuid`;
  });
  return { id: row.id, provenance: candidate.label, role: row.role, deleted: row.deleted,
    receiptIdMatches: !candidate.id || candidate.id === row.id,
    references: JSON.parse(readMain(`SELECT coalesce(json_agg(r), '[]') FROM (${references.join(' UNION ALL ')}) r WHERE r.count>0;`)),
  };
});
const protectedList = [...allow].map(quote).join(',');
const inventory = JSON.parse(readMain(`SELECT json_build_object(
  'totalUsers',count(*),
  'softDeleted',count(*) FILTER (WHERE deleted_at IS NOT NULL),
  'protected',count(*) FILTER (WHERE lower(email) IN (${protectedList}) AND deleted_at IS NULL),
  'outsideList',count(*) FILTER (WHERE lower(email) NOT IN (${protectedList})),
  'activeOutsideList',count(*) FILTER (WHERE lower(email) NOT IN (${protectedList}) AND deleted_at IS NULL AND status::text = 'ACTIVE'))
  FROM public.users;`));
console.log(JSON.stringify({ definedAccounts: accounts.length, ...inventory, matchedReceipts: records }, null, 2));
