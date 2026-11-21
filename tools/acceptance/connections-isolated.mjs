#!/usr/bin/env node
/** Explicit Task157 isolated acceptance. Never reads .env or existing databases. */
import { createRequire } from "node:module";
import { readFileSync, writeFileSync, existsSync, chmodSync, mkdirSync } from "node:fs";
import { randomBytes, randomUUID } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import { resolve } from "node:path";
import { homedir } from "node:os";
import { connectMapRuntime, mapRuntimeOrigin } from "./loopback-map-proxy.mjs";
const root = resolve(import.meta.dirname, "../..");
const require = createRequire(resolve(root, "apps/api/package.json"));
const instance = process.argv.includes('--instance=159') ? 159 : 157;
const databasePort = instance === 159 ? 55459 : 55457;
const redisPort = instance === 159 ? 56359 : 56357;
const stateDirectory = resolve(homedir(), ".local/share/loca-test-workspaces/task159");
const configPath = instance === 159 ? resolve(stateDirectory, "runtime.json") : `/tmp/loca-task${instance}-isolated.json`;
const receiptPath = `/tmp/loca-task${instance}-isolated-receipt.json`;
let step = "authorization";
const args = new Set(process.argv.slice(2));
if (args.has("--help")) {
  console.log(
    "Explicitly authorized only: node tools/acceptance/connections-isolated.mjs --run-isolated [--smoke]\nFresh Task157 PostgreSQL55457 / Redis56357 / API3157. Never reads .env or current DB. Private config in /tmp, safe receipt separate. Containers retained; no automatic deletion.",
  );
  process.exit(0);
}
if (!args.has("--run-isolated") && !args.has("--serve-only"))
  throw new Error("Requires --run-isolated after explicit user approval");
// Validate before runtime or database operations. Optional origin only; never a key.
if (process.env.LOCA_RUNTIME_MAP_URL) mapRuntimeOrigin(process.env.LOCA_RUNTIME_MAP_URL);
let app, pool;
function save(c) {
  if (instance === 159) mkdirSync(stateDirectory, { recursive: true, mode: 0o700 });
  writeFileSync(configPath, JSON.stringify(c), { mode: 0o600 });
  chmodSync(configPath, 0o600);
}
function docker(cmd, input) {
  try {
    return execFileSync("docker", cmd, {
      input,
      stdio: ["pipe", "pipe", "pipe"],
      maxBuffer: 8 * 1024 * 1024,
    }).toString();
  } catch {
    throw new Error("Isolated Docker operation failed; details withheld");
  }
}
try {
  step = "prepare private isolated configuration";
  let c;
  if (existsSync(configPath)) {
    c = JSON.parse(readFileSync(configPath, "utf8"));
    if (c.scope !== `loca-task${instance}-isolated`)
      throw new Error("Unexpected private config scope");
  } else {
    if (args.has("--serve-only"))
      throw new Error("Serve-only requires existing private configuration");
    c = {
      scope: `loca-task${instance}-isolated`,
      container: `loca-task${instance}-postgres`,
      redisContainer: `loca-task${instance}-redis`,
      database: `loca_task${instance}`,
      user: `loca_task${instance}`,
      password: randomBytes(24).toString("hex"),
      jwt: randomBytes(48).toString("hex"),
      refresh: randomBytes(48).toString("hex"),
      accountPassword: randomBytes(24).toString("base64url") + "aA1!",
      ids: {
        category: randomUUID(),
        type: randomUUID(),
        courierCategory: randomUUID(),
        courierType: randomUUID(),
        foodModule: randomUUID(),
        deliveryModule: randomUUID(),
        preorderService: randomUUID(),
        courierService: randomUUID(),
        secondCourierService: randomUUID(),
      },
      accounts: {},
    };
    save(c);
  }
  for (const [name, image, port, env] of [
    [
      c.container,
      "postgis/postgis:16-3.4-alpine",
      `127.0.0.1:${databasePort}:5432`,
      [
        "-e",
        `POSTGRES_USER=${c.user}`,
        "-e",
        `POSTGRES_DB=${c.database}`,
        "-e",
        `POSTGRES_PASSWORD=${c.password}`,
      ],
    ],
    [c.redisContainer, "redis:7-alpine", `127.0.0.1:${redisPort}:6379`, []],
  ]) {
    step = "prepare Task157 container";
    let label;
    try {
      label = docker([
        "inspect",
        "--format",
        '{{index .Config.Labels "loca.acceptance"}}',
        name,
      ]).trim();
    } catch {}
    if (label !== undefined) {
      if (label !== `task${instance}`) throw new Error("Refusing unrelated container");
      docker(["start", name]);
    } else
      docker([
        "run",
        "-d",
        "--name",
        name,
        "--label",
        `loca.acceptance=task${instance}`,
        "-p",
        port,
        ...env,
        image,
      ]);
  }
  step = "wait for fresh PostgreSQL";
  let dbReady = false;
  for (let i = 0; i < 60; i++) {
    try {
      docker([
        "exec",
        c.container,
        "pg_isready",
        "-U",
        c.user,
        "-d",
        c.database,
      ]);
      dbReady = true;
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 400));
    }
  }
  if (!dbReady) throw new Error("Isolated PostgreSQL not ready");
  const sql = (text) =>
    docker(
      [
        "exec",
        "-i",
        c.container,
        "psql",
        "-v",
        "ON_ERROR_STOP=1",
        "-U",
        c.user,
        "-d",
        c.database,
      ],
      text,
    );
  step = "apply schema ONLY in isolated container";
  if (args.has("--serve-only") && !c.setupComplete)
    throw new Error("Serve-only requires existing setup receipt");
  if (!c.setupComplete) {
    const exists = sql("SELECT to_regclass('public.users') IS NOT NULL;");
    if (
      /\bt\b/.test(exists) &&
      !/^0$/.test(
        sql("COPY (SELECT count(*) FROM public.users) TO STDOUT").trim(),
      )
    )
      throw new Error(
        "Refusing to seed populated schema without setup receipt",
      );
    for (const file of [
      "apps/api/src/database/schema/init.sql",
      "apps/api/src/database/migrations/20261026_connection_details.sql",
      "apps/api/src/database/migrations/20261027_split_mobility_freight.sql",
      "apps/api/src/service-requests/persistence/schema.sql",
      "apps/api/src/database/migrations/20261029_connection_workflows.sql",
      "apps/api/src/database/migrations/20261030_catalog_integrity.sql",
    ])
      sql(readFileSync(resolve(root, file), "utf8"));
    step = "seed synthetic isolated fixtures";
    step = "load isolated seed libraries";
    const { Client } = require("pg"),
      bcrypt = require("bcrypt");
    pool = new Client({
      host: "127.0.0.1",
      port: databasePort,
      user: c.user,
      password: c.password,
      database: c.database,
    });
    step = "hash isolated account password";
    const hash = await bcrypt.hash(c.accountPassword, 10);
    step = "connect isolated fixture database";
    await pool.connect();
    await pool.query("BEGIN");
    for (const [label, fullName] of [
      ["customer", "[QA157] Anh A"],
      ["merchant", "[QA157] Tiệm bánh"],
      ["courier", "[QA157] Shipper B"],
      ["secondCourier", "[QA157] Shipper C"],
      ["admin", "[QA157] Quản trị"],
    ]) {
      if (instance === 159 && label !== "admin") continue;
      step = "insert synthetic " + label;
      const id = randomUUID(),
        email = `${label.toLowerCase()}.task${instance}@example.test`;
      c.accounts[label] = { id, email, password: c.accountPassword };
      await pool.query(
        "INSERT INTO users(id,email,role,status,email_verified_at) VALUES($1,$2,$3,'ACTIVE',clock_timestamp())",
        [id, email, label === "admin" ? "ADMIN" : "USER"],
      );
      await pool.query(
        "INSERT INTO user_security(user_id,password_hash) VALUES($1,$2)",
        [id, hash],
      );
      await pool.query(
        "INSERT INTO user_profiles(user_id,full_name) VALUES($1,$2)",
        [id, fullName.replace("QA157", `QA${instance}`)],
      );
    }
    if (instance === 157) {
    step = "insert synthetic catalog";
    const i = c.ids;
    await pool.query(
      "INSERT INTO service_categories(id,slug,name,is_active) VALUES($1,'qa157-food','[QA157] Ăn uống',true),($2,'qa157-delivery','[QA157] Lấy hộ',true)",
      [i.category, i.courierCategory],
    );
    await pool.query(
      "INSERT INTO service_types(id,category_id,slug,name,is_active) VALUES($1,$2,'qa157-bakery','[QA157] Tiệm bánh',true),($3,$4,'qa157-courier','[QA157] Lấy và giao hộ',true)",
      [i.type, i.category, i.courierType, i.courierCategory],
    );
    await pool.query(
      "INSERT INTO config_modules(id,code,name,is_active) VALUES($1,'order_food','Đặt trước',true),($2,'delivery','Lấy và giao hộ',true)",
      [i.foodModule, i.deliveryModule],
    );
    await pool.query(
      "INSERT INTO service_type_modules(service_type_id,config_module_id,is_enabled) VALUES($1,$2,true),($3,$4,true)",
      [i.type, i.foodModule, i.courierType, i.deliveryModule],
    );
    for (const [id, owner, type, name, module, details] of [
      [
        i.preorderService,
        c.accounts.merchant.id,
        i.type,
        "[QA157] Tiệm Bánh Flan",
        "order_food",
        {
          schemaVersion: 2,
          profileKind: "food",
          group: "food",
          menu: [{ name: "Bánh Flan trứng", price: 15000 }],
          notes: "Giá tham khảo, thỏa thuận trực tiếp.",
        },
      ],
      [
        i.courierService,
        c.accounts.courier.id,
        i.courierType,
        "[QA157] Shipper B",
        "delivery",
        {},
      ],
      [
        i.secondCourierService,
        c.accounts.secondCourier.id,
        i.courierType,
        "[QA157] Shipper C",
        "delivery",
        {},
      ],
    ]) {
      const profile = randomUUID();
      await pool.query(
        "INSERT INTO services(id,owner_id,service_type_id,name,address,phone,base_location,approval_status,is_active) VALUES($1,$2,$3,$4,'Địa điểm QA tổng hợp','0900000157',ST_SetSRID(ST_MakePoint(105.77,10.03),4326)::geography,'APPROVED',true)",
        [id, owner, type, name],
      );
      await pool.query(
        "INSERT INTO service_profiles(id,service_id,version_no,name,address,phone,base_location,status,reviewed_by,reviewed_at,connection_details) VALUES($1,$2,1,$3,'Địa điểm QA tổng hợp','0900000157','POINT(105.77 10.03)','APPROVED',$4,clock_timestamp(),$5)",
        [profile, id, name, c.accounts.admin.id, JSON.stringify(details)],
      );
      await pool.query(
        "UPDATE services SET published_profile_id=$2 WHERE id=$1",
        [id, profile],
      );
      await pool.query(
        "INSERT INTO service_presence(service_id,status,location_sharing_enabled) VALUES($1,'AVAILABLE',false)",
        [id],
      );
      await pool.query(
        "INSERT INTO service_module_configs(service_id,module_code,is_enabled) VALUES($1,$2,true)",
        [id, module],
      );
    }
    }
    await pool.query("COMMIT");
    await pool.end();
    pool = undefined;
    c.setupComplete = true;
    save(c);
  }
  step = "bootstrap isolated API";
  Object.assign(process.env, {
    NODE_ENV: "test",
    DATABASE_HOST: "127.0.0.1",
    DATABASE_PORT: String(databasePort),
    DATABASE_USER: c.user,
    DATABASE_NAME: c.database,
    DATABASE_PASSWORD: c.password,
    JWT_ACCESS_SECRET: c.jwt,
    JWT_REFRESH_SECRET: c.refresh,
    JWT_ACCESS_EXPIRATION: "12h",
    REQUIRE_EMAIL_VERIFICATION: "false",
    REDIS_HOST: "127.0.0.1",
    REDIS_PORT: String(redisPort),
    REDIS_PASSWORD: "",
    BOOKING_SIMULATION: instance === 159 ? "true" : "false",
  });
  // No import of main.ts: startup never loads .env or production configuration.
  const { NestFactory } = require("@nestjs/core"),
    { ValidationPipe, ServiceUnavailableException } = require("@nestjs/common");
  const { AppModule } = await import(
    resolve(root, "apps/api/dist/app.module.js")
  );
  app = await NestFactory.create(AppModule, { logger: ["error", "warn"] });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );
  app.enableCors({
    origin: [
      "http://localhost:5182",
      "http://127.0.0.1:5182",
      "http://localhost:5183",
      "http://127.0.0.1:5183",
      "http://localhost:5184",
      "http://127.0.0.1:5184",
    ],
    credentials: true,
  });
  const { MapService } = await import(
    resolve(root, "apps/api/dist/map/map.service.js")
  );
  if (!process.env.GOONG_MAPTILES_KEY) app.get(MapService).getMap = () => {
    throw new ServiceUnavailableException(
      "Bản đồ thật chưa được cấu hình trong môi trường nghiệm thu cách ly",
    );
  };
  if (process.env.LOCA_RUNTIME_MAP_URL) {
    connectMapRuntime(app.get(MapService), process.env.LOCA_RUNTIME_MAP_URL,
      () => new ServiceUnavailableException("Nguồn bản đồ runtime chưa khả dụng"));
    console.log("Read-only loopback map proxy enabled; credentials are not copied.");
  }
  await app.listen(3157, "127.0.0.1");
  step = "normal isolated test logins";
  for (const account of Object.values(c.accounts)) {
    const r = await fetch("http://127.0.0.1:3157/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: account.email,
        password: account.password,
      }),
    });
    const data = await r.json();
    if (r.status !== 200 && r.status !== 201) {
      console.log(
        "Isolated login rejection:",
        r.status,
        JSON.stringify(data.message),
      );
      throw new Error("Isolated login rejected");
    }
    account.token = data.accessToken;
  }
  save(c);
  const receipt = {
    scope: c.scope,
    api: "http://127.0.0.1:3157",
    databasePort,
    redisPort,
    containers: [c.container, c.redisContainer],
    schemaApplied: true,
    syntheticActors: Object.keys(c.accounts),
    fixtureServices: c.ids,
    existingDatabaseTouched: false,
    readyAt: new Date().toISOString(),
  };
  writeFileSync(receiptPath, JSON.stringify(receipt, null, 2));
  console.log(
    `READY Task${instance} isolated API3157/PostgreSQL${databasePort}/Redis${redisPort}; current database untouched. Private login configuration saved outside repository.`,
  );
  if (args.has("--smoke") && instance === 157) {
    step = "run real isolated API smoke";
    const run = spawn(
      process.execPath,
      [
        resolve(root, "tools/connection-workflows-smoke.mjs"),
        "--run-isolated",
        "--base-url",
        "http://127.0.0.1:3157",
        "--preorder-service",
        c.ids.preorderService,
        "--courier-service",
        c.ids.courierService,
        "--second-courier-service",
        c.ids.secondCourierService,
      ],
      {
        env: {
          ...process.env,
          LOCA_SMOKE_CUSTOMER_TOKEN: c.accounts.customer.token,
          LOCA_SMOKE_MERCHANT_TOKEN: c.accounts.merchant.token,
          LOCA_SMOKE_COURIER_TOKEN: c.accounts.courier.token,
          LOCA_SMOKE_SECOND_COURIER_TOKEN: c.accounts.secondCourier.token,
          LOCA_SMOKE_ADMIN_TOKEN: c.accounts.admin.token,
        },
        stdio: "inherit",
      },
    );
    const exitCode = await new Promise((resolve) => run.once("exit", resolve));
    receipt.smokeExitCode = exitCode;
    writeFileSync(receiptPath, JSON.stringify(receipt, null, 2));
    if (exitCode !== 0) throw new Error("Isolated API smoke failed");
  }
  for (const signal of ["SIGINT", "SIGTERM"])
    process.on(signal, async () => {
      await app.close();
      process.exit(0);
    });
} catch (e) {
  console.error(
    `FAIL isolated acceptance step: ${step}; code=${typeof e?.code === "string" ? e.code : "unavailable"}; type=${e?.name || "unknown"}; details withheld.`,
  );
  if (pool) await pool.end().catch(() => {});
  if (app) await app.close().catch(() => {});
  process.exitCode = 1;
}
