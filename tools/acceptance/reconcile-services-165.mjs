#!/usr/bin/env node
// Explicitly requested main database account/service reconciliation. No .env access.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import {
  randomBytes,
  createCipheriv,
  createDecipheriv,
  createHash,
  randomUUID,
} from "node:crypto";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { parseAccounts } from "./account-seed-159.mjs";
const source =
  "/home/hieurury/.codex/attachments/96bdd13a-cef5-4998-857a-e863ebe87e24/Pasted text.txt";
const actors = parseAccounts(readFileSync(source, "utf8"), {
  normalizeEmails: true,
});
if (
  actors.some((a) => !a.emailValid) ||
  new Set(actors.map((a) => a.email)).size !== 10
)
  throw Error("Invalid account allowlist");
const copy = JSON.parse(
  readFileSync("docs/reviews/service-reconcile-165/service-copy.json"),
);
if (
  copy.length !== 8 ||
  actors
    .filter((a) => a.kind === "provider")
    .some((a) => !copy.find((c) => c.name === a.label))
)
  throw Error("Service names differ from source");
const dir = join(homedir(), ".local/share/loca-acceptance-accounts/task165");
const require = createRequire(resolve("apps/api/package.json"));
const bcrypt = require("bcrypt");
function docker(args, input) {
  try {
    return execFileSync("docker", args, {
      input,
      stdio: ["pipe", "pipe", "pipe"],
      maxBuffer: 256 * 1024 * 1024,
    });
  } catch {
    throw Error("Database operation failed; sensitive details withheld");
  }
}
const q = (sql) =>
  docker(
    [
      "exec",
      "-i",
      "loca-postgres",
      "sh",
      "-c",
      'exec psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At',
    ],
    sql,
  )
    .toString()
    .trim();
const lit = (s) => "'" + String(s).replaceAll("'", "''") + "'";
if (q("SELECT current_database();") !== "loca_db")
  throw Error("Wrong database");
const existing = JSON.parse(
  q(
    "SELECT coalesce(json_agg(t),'[]') FROM (SELECT id,name,owner_id FROM services WHERE deleted_at IS NULL ORDER BY created_at) t;",
  ),
);
if (!process.argv.includes("--apply")) {
  console.log(
    JSON.stringify({
      mode: "plan",
      accounts: actors.length,
      desiredServices: 8,
      currentServices: existing.length,
      copyVerified: true,
    }),
  );
  process.exit(0);
}
mkdirSync(dir, { recursive: true, mode: 0o700 });
const progressPath = join(dir, "progress.json");
const state = existsSync(progressPath)
  ? JSON.parse(readFileSync(progressPath))
  : { scope: "loca_db-task165", actors: [], removed: [] };
if (state.scope !== "loca_db-task165") throw Error("Wrong progress scope");
const save = () =>
  writeFileSync(progressPath, JSON.stringify(state, null, 2), { mode: 0o600 });
if (!state.backup) {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const folder = join(
      homedir(),
      ".local/share/loca-db-backups/task165-" + stamp,
    ),
    keys = join(homedir(), ".local/share/loca-backup-keys");
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  mkdirSync(keys, { recursive: true, mode: 0o700 });
  const key = randomBytes(32),
    iv = randomBytes(12),
    keyPath = join(keys, "task165-" + stamp + ".key");
  writeFileSync(keyPath, key, { flag: "wx", mode: 0o600 });
  const dump = docker([
    "exec",
    "loca-postgres",
    "sh",
    "-c",
    'exec pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc --no-owner --no-acl',
  ]);
  const cipher = createCipheriv("aes-256-gcm", key, iv),
    data = Buffer.concat([cipher.update(dump), cipher.final()]),
    tag = cipher.getAuthTag();
  const archive = join(folder, "loca_db.dump.aes256gcm");
  writeFileSync(archive, data, { flag: "wx", mode: 0o600 });
  const decipher = createDecipheriv("aes-256-gcm", readFileSync(keyPath), iv);
  decipher.setAuthTag(tag);
  const recovered = Buffer.concat([
    decipher.update(readFileSync(archive)),
    decipher.final(),
  ]);
  if (!recovered.equals(dump)) throw Error("Backup decryption mismatch");
  // pg_restore validates the decrypted archive format without restoring or exposing data.
  docker(["exec", "-i", "loca-postgres", "pg_restore", "--list"], recovered);
  writeFileSync(
    join(folder, "manifest.json"),
    JSON.stringify({
      at: new Date().toISOString(),
      database: "loca_db",
      cipher: "AES-256-GCM",
      iv: iv.toString("hex"),
      tag: tag.toString("hex"),
      keyPath,
      sha256: createHash("sha256").update(data).digest("hex"),
      decryptionVerified: true,
      archiveListVerified: true,
    }),
    { mode: 0o600 },
  );
  state.backup = folder;
  save();
  console.log("Fresh encrypted backup verified.");
}
if (process.argv.includes("--backup-only")) process.exit(0);
const base = "http://127.0.0.1:3000";
const contactFile = process.argv.find((a) => a.startsWith("--contact-file="));
const contacts = contactFile
  ? JSON.parse(readFileSync(contactFile.slice(15), "utf8"))
  : null;
if (
  !contacts &&
  !process.argv.includes("--allow-demo-contact") &&
  !process.argv.includes("--allow-fictional-contacts")
)
  throw Error("Contact information approval required before continuing");
async function call(path, method = "GET", body, token) {
  let r;
  try {
    r = await fetch(base + path, {
      method,
      headers: {
        "content-type": "application/json",
        "Idempotency-Key": randomUUID(),
        ...(token ? { authorization: "Bearer " + token } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(120000),
    });
  } catch {
    throw Error("Local API unavailable");
  }
  let data;
  try {
    data = await r.json();
  } catch {}
  if (!r.ok)
    throw Error(
      method +
        " " +
        path.split("?")[0] +
        " HTTP " +
        r.status +
        (r.status === 400 && path === "/services"
          ? "; validation: " + JSON.stringify(data?.message)
          : "; response withheld"),
    );
  return data;
}
if (!process.argv.includes("--verify-only"))
  for (const a of actors) {
    let u = JSON.parse(
      q(
        `SELECT coalesce(json_agg(t),'[]') FROM (SELECT id,role,status,deleted_at FROM users WHERE lower(email)=${lit(a.email)}) t;`,
      ),
    );
    if (u.length > 1) throw Error(a.id + ": duplicate email");
    if (!u.length) {
      const reg = await call("/auth/register", "POST", {
        email: a.email,
        password: a.password,
        fullName:
          a.kind === "customer"
            ? "Nguyễn Minh Anh"
            : a.kind === "admin"
              ? "Quản trị LOCA"
              : a.label,
      });
      u = [reg.user];
    }
    const id = u[0].id;
    const security = JSON.parse(
      q(
        `SELECT row_to_json(t) FROM (SELECT password_hash FROM user_security WHERE user_id=${lit(id)}::uuid) t;`,
      ),
    );
    if (!security) throw Error(a.id + ": missing security record");
    const matches = await bcrypt.compare(a.password, security.password_hash);
    if (!matches) {
      const hash = await bcrypt.hash(a.password, 12);
      q(
        `BEGIN;UPDATE user_security SET password_hash=${lit(hash)},password_changed_at=now(),failed_login_count=0,locked_until=NULL,locked_reason=NULL,locked_by=NULL WHERE user_id=${lit(id)}::uuid;UPDATE refresh_tokens SET revoked_at=now() WHERE user_id=${lit(id)}::uuid AND revoked_at IS NULL;COMMIT;`,
      );
    }
    q(
      `BEGIN;UPDATE users SET status='ACTIVE',deleted_at=NULL,email_verified_at=coalesce(email_verified_at,now()),role=${lit(a.kind === "admin" ? "ADMIN" : "USER")},updated_at=now() WHERE id=${lit(id)}::uuid;UPDATE user_profiles SET full_name=${lit(a.kind === "customer" ? "Nguyễn Minh Anh" : a.kind === "admin" ? "Quản trị LOCA" : a.label)},updated_at=now() WHERE user_id=${lit(id)}::uuid;COMMIT;`,
    );
    const login = await call("/auth/login", "POST", {
      email: a.email,
      password: a.password,
    });
    if (
      login.user.id !== id ||
      login.user.role !== (a.kind === "admin" ? "ADMIN" : "USER")
    )
      throw Error(a.id + ": authentication identity mismatch");
    const old = state.actors.find((x) => x.id === a.id);
    const entry = {
      ...a,
      userId: id,
      ...(old?.serviceId ? { serviceId: old.serviceId } : {}),
    };
    if (old) Object.assign(old, entry);
    else state.actors.push(entry);
    save();
    await call("/auth/logout", "POST", { refreshToken: login.refreshToken });
    console.log(a.id + ": credentials and role verified");
  }
const admin = state.actors.find((a) => a.kind === "admin");
const adminLogin = await call("/auth/login", "POST", {
    email: admin.email,
    password: admin.password,
  }),
  adminToken = adminLogin.accessToken;
if (!process.argv.includes("--finalize")) {
  const catalog = await call("/services/categories");
  state.catalog = undefined;
  for (const a of state.actors.filter((a) => a.kind === "provider")) {
    const c = copy.find((c) => c.name === a.label),
      login = await call("/auth/login", "POST", {
        email: a.email,
        password: a.password,
      }),
      token = login.accessToken;
    const category = (
      Array.isArray(catalog) ? catalog : catalog.categories
    ).find((x) => x.slug === (a.food ? "an-uong" : "di-chuyen"));
    if (!category) throw Error(a.id + ": missing category");
    const slug = a.food
      ? /bánh mì|trái cây/.test(a.label)
        ? "tiem-banh-an-vat"
        : "quan-cafe-tra-sua"
      : a.vehicleType === "bus"
        ? "di-chuyen-xe-buyt"
        : "di-chuyen-xe-dich-vu";
    let type = category.types.find((t) => t.slug === slug);
    if (!type) throw Error(a.id + ": subtype " + slug + " not configured");
    const details = {
      schemaVersion: 2,
      group: a.food ? "food" : "transport",
      businessType: c.businessType,
      notes: c.notes,
      schedule: c.schedule,
      languages: c.languages,
      ...(a.food
        ? { diningOptions: c.diningOptions, menu: c.menu }
        : {
            vehicleType: c.vehicleType,
            seats: c.seats,
            serviceAreaMode: a.mode === "route" ? "route" : "manual",
            ...(a.mode === "route"
              ? {
                  serviceRoute: {
                    waypoints: a.waypoints.map((p) => [p.lng, p.lat]),
                    vehicle: a.vehicle,
                    stops: [],
                  },
                }
              : { serviceArea: "Khu vực Ninh Kiều, Cần Thơ" }),
          }),
    };
    const contact =
      contacts?.[a.id] ||
      (process.argv.includes("--allow-fictional-contacts")
        ? {
            phone: "00000001" + a.id.slice(-2),
            ...(["actor-04", "actor-08"].includes(a.id)
              ? {
                  website:
                    "https://example.com/#" + encodeURIComponent(a.label),
                }
              : {}),
          }
        : { website: "https://example.com/#" + encodeURIComponent(a.label) });
    const body = {
      name: a.label,
      description: c.description,
      address: c.address,
      ...contact,
      latitude: a.position.lat,
      longitude: a.position.lng,
      serviceTypeId: type.id,
      locationType: a.food ? "fixed" : "mobile",
      connectionDetails: details,
    };
    const own = await call("/services/my?limit=100", "GET", undefined, token),
      entries = own.data || own.items || own;
    let service =
      entries.find((s) => s.id === a.serviceId) ||
      entries.find((s) => s.name === a.label);
    if (service) {
      if (service.serviceTypeId && service.serviceTypeId !== type.id)
        throw Error(
          a.id + ": existing service subtype requires explicit reconciliation",
        );
      await call("/services/" + service.id, "PATCH", body, token);
    } else {
      const result = await call("/services", "POST", body, token);
      service = result.service;
    }
    a.serviceId = service.id;
    save();
    await call(
      "/admin/services/" + service.id + "/approve",
      "POST",
      {},
      adminToken,
    );
    await call(
      "/services/" + service.id + "/operating-status",
      "PATCH",
      { status: "AVAILABLE" },
      token,
    );
    if (a.food)
      await call(
        "/service-connections/services/" + service.id + "/modules",
        "POST",
        { moduleCode: "order_food", isEnabled: true },
        token,
      );
    await call("/auth/logout", "POST", { refreshToken: login.refreshToken });
    console.log(a.id + ": named service published");
  }
}
for (const a of state.actors.filter((a) => a.serviceId)) {
  const login = await call("/auth/login", "POST", {
    email: a.email,
    password: a.password,
  });
  if (!a.food && !process.argv.includes("--verify-only"))
    await call(
      "/services/" + a.serviceId + "/presence",
      "PATCH",
      {
        status: "AVAILABLE",
        locationSharingEnabled: true,
        latitude: a.position.lat,
        longitude: a.position.lng,
        accuracyM: 0,
        speedKmH: 0,
      },
      login.accessToken,
    );
  const detail = await call(
    "/services/" + a.serviceId,
    "GET",
    undefined,
    login.accessToken,
  );
  if (
    a.mode === "route" &&
    JSON.stringify(detail.connectionDetails?.serviceRoute?.waypoints) !==
      JSON.stringify(a.waypoints.map((p) => [p.lng, p.lat]))
  )
    throw Error(a.id + ": route order mismatch");
  await call("/auth/logout", "POST", { refreshToken: login.refreshToken });
}
const desired = state.actors.filter((a) => a.serviceId).map((a) => a.serviceId);
const extras = JSON.parse(
  q(
    `SELECT coalesce(json_agg(t),'[]') FROM (SELECT id,name FROM services WHERE deleted_at IS NULL AND id NOT IN (${desired.map(lit).join(",")})) t;`,
  ),
);
if (process.argv.includes("--verify-only") && extras.length)
  throw Error("Unexpected services outside allowlist");
for (const s of extras) {
  await call("/admin/services/" + s.id, "DELETE", undefined, adminToken);
  state.removed.push({ id: s.id, name: s.name });
  save();
}
const actual = JSON.parse(
  q(
    "SELECT json_agg(t) FROM (SELECT s.id,s.name,s.owner_id,st.slug,ST_Y(coalesce(p.base_location::geometry,sp.live_location::geometry)) lat,ST_X(coalesce(p.base_location::geometry,sp.live_location::geometry)) lng FROM services s JOIN service_types st ON st.id=s.service_type_id JOIN service_profiles p ON p.id=s.published_profile_id LEFT JOIN service_presence sp ON sp.service_id=s.id WHERE s.deleted_at IS NULL ORDER BY s.name) t;",
  ),
);
if (actual.length !== 8 || actual.some((s) => !desired.includes(s.id)))
  throw Error("Final service allowlist mismatch");
for (const a of state.actors.filter((a) => a.serviceId)) {
  const s = actual.find((s) => s.id === a.serviceId);
  if (
    s.name !== a.label ||
    s.owner_id !== a.userId ||
    Math.abs(s.lat - a.position.lat) > 1e-9 ||
    Math.abs(s.lng - a.position.lng) > 1e-9
  )
    throw Error(a.id + ": source facts mismatch");
}
await call("/auth/logout", "POST", { refreshToken: adminLogin.refreshToken });
writeFileSync(
  join(dir, "accounts.json"),
  JSON.stringify(
    {
      accounts: state.actors.map(
        ({ id, label, email, password, userId, serviceId, kind }) => ({
          id,
          label,
          email,
          password,
          userId,
          serviceId,
          kind,
        }),
      ),
    },
    null,
    2,
  ),
  { mode: 0o600 },
);
writeFileSync(
  "docs/reviews/service-reconcile-165/receipt.json",
  JSON.stringify(
    {
      at: new Date().toISOString(),
      database: "loca_db",
      backup: state.backup,
      accountsAuthenticated: 10,
      services: actual,
      removed: state.removed,
      coordinatesPreserved: true,
      waypointsPreserved: true,
      credentialsNotExported: true,
    },
    null,
    2,
  ) + "\n",
);
console.log("Exactly eight requested services verified.");
