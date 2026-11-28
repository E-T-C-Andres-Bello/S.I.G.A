#!/usr/bin/env node
/**
 * S.I.G.A. — Limpieza segura de datos en Neon PostgreSQL conservando usuarios
 *
 * Vacía todas las tablas operativas, académicas, de auditoría y workflows en una
 * transacción atómica con `TRUNCATE ... RESTART IDENTITY RESTRICT` (sin `CASCADE`),
 * preservando intactos los usuarios, credenciales Better Auth, perfiles y tablas
 * RBAC/FK indispensables para que el inicio de sesión y las migraciones sigan operativos.
 *
 * Uso:
 *   npm run db:reset-data                                       -> Simulación (--dry-run, por defecto)
 *   npm run db:reset-data -- --execute                          -> Ejecuta limpieza tras confirmación interactiva
 *   npm run db:reset-data -- --execute --clear-sessions         -> También limpia sesiones activas y tokens auth
 *   npm run db:reset-data -- --execute --yes --confirm-db <db>  -> Modo no interactivo verificando nombre de BD
 *   node scripts/db/reset-data-keep-users.mjs --self-test       -> Valida lógica y clasificación sin tocar la red
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import readline from "node:readline/promises";
import pg from "pg";

const { Client } = pg;

const ROOT_DIR = process.cwd();
const MIGRATIONS_DIR = path.join(ROOT_DIR, "neon", "migrations");
const SAFE_IDENT_RE = /^[a-z_][a-z0-9_]*$/;

const EXCLUDED_SCHEMAS = new Set([
  "pg_catalog",
  "information_schema",
  "siga_internal",
  "auth",
  "extensions",
]);

const CORE_PRESERVED_TABLES = new Set([
  // Better Auth: identidad y credenciales de acceso
  "public.auth_user",
  "public.auth_account",
  "public.auth_passkey",
  // S.I.G.A.: perfil institucional y estructura RBAC (requerida por login y FKs ON DELETE RESTRICT)
  "public.users",
  "public.user_roles",
  "public.roles",
  "public.permissions",
  "public.role_permissions",
  // Referenciada por public.user_roles(mencion_id) con ON DELETE RESTRICT
  "public.menciones",
]);

const AUTH_SESSION_TABLES = new Set([
  "public.auth_session",
  "public.auth_verification",
]);

function isExcludedSchema(schema) {
  return (
    EXCLUDED_SCHEMAS.has(schema) ||
    schema.startsWith("pg_toast") ||
    schema.startsWith("pg_temp") ||
    schema.startsWith("neon_auth")
  );
}

function getPreservedTableSet({ clearSessions = false } = {}) {
  const preserved = new Set(CORE_PRESERVED_TABLES);
  if (!clearSessions) {
    for (const tbl of AUTH_SESSION_TABLES) {
      preserved.add(tbl);
    }
  }
  return preserved;
}

function quoteQualifiedTable(schema, name) {
  if (!SAFE_IDENT_RE.test(schema) || !SAFE_IDENT_RE.test(name)) {
    throw new Error(`Identificador SQL no válido: ${schema}.${name}`);
  }
  return `"${schema}"."${name}"`;
}

function classifyTables(discoveredTables, { clearSessions = false } = {}) {
  const preservedSet = getPreservedTableSet({ clearSessions });
  const preserved = [];
  const targets = [];

  for (const tbl of discoveredTables) {
    if (isExcludedSchema(tbl.schema)) continue;
    const fqname = `${tbl.schema}.${tbl.name}`;
    const entry = { schema: tbl.schema, name: tbl.name, fqname };
    if (preservedSet.has(fqname)) {
      preserved.push(entry);
    } else {
      targets.push(entry);
    }
  }

  preserved.sort((a, b) => a.fqname.localeCompare(b.fqname));
  targets.sort((a, b) => a.fqname.localeCompare(b.fqname));
  return { preserved, targets };
}

function buildTruncateSql(targetTables) {
  if (!Array.isArray(targetTables) || targetTables.length === 0) {
    throw new Error("No hay tablas destino para truncar.");
  }
  const quoted = targetTables.map((t) => quoteQualifiedTable(t.schema, t.name));
  // RESTRICT (sin CASCADE) garantiza a nivel de motor que ninguna tabla preservada sea tocada.
  return `TRUNCATE TABLE ${quoted.join(", ")} RESTART IDENTITY RESTRICT`;
}

function findBlockingForeignKeys(foreignKeys, targetTables) {
  const targetSet = new Set(targetTables.map((t) => t.fqname));
  return foreignKeys.filter(
    (fk) => !targetSet.has(fk.sourceTable) && targetSet.has(fk.targetTable)
  );
}

function parseCliArgs(argv) {
  const opts = {
    execute: false,
    dryRun: true,
    clearSessions: false,
    yes: false,
    confirmDb: null,
    selfTest: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--execute") {
      opts.execute = true;
      opts.dryRun = false;
    } else if (arg === "--dry-run") {
      opts.execute = false;
      opts.dryRun = true;
    } else if (arg === "--clear-sessions") {
      opts.clearSessions = true;
    } else if (arg === "--yes") {
      opts.yes = true;
    } else if (arg === "--confirm-db") {
      const next = argv[i + 1];
      if (!next || next.startsWith("--")) {
        throw new Error("El flag --confirm-db requiere el nombre exacto de la base de datos.");
      }
      opts.confirmDb = next.trim();
      i += 1;
    } else if (arg === "--self-test") {
      opts.selfTest = true;
    } else if (arg === "--help" || arg === "-h") {
      opts.help = true;
    } else {
      throw new Error(`Argumento desconocido: ${arg}. Usa --help para ver las opciones válidas.`);
    }
  }

  if (opts.yes && !opts.execute) {
    throw new Error("El flag --yes solo puede usarse junto a --execute y --confirm-db <nombre_bd>.");
  }
  if (opts.yes && !opts.confirmDb) {
    throw new Error("Para confirmar en modo no interactivo debes indicar --confirm-db <nombre_bd>.");
  }
  if (opts.confirmDb && !opts.execute) {
    throw new Error("El flag --confirm-db requiere --execute.");
  }

  return opts;
}

function printUsage() {
  console.log(`S.I.G.A. — Limpieza segura de datos en Neon PostgreSQL (conservando usuarios)

Uso:
  npm run db:reset-data
    Ejecuta una simulación de solo lectura (--dry-run) mostrando conteos y tablas afectadas.

  npm run db:reset-data -- --execute
    Muestra el resumen y solicita escribir el nombre exacto de la BD para vaciar los datos.

  npm run db:reset-data -- --execute --clear-sessions
    Igual que --execute, pero también limpia sesiones activas (auth_session / auth_verification).

  npm run db:reset-data -- --execute --yes --confirm-db <nombre_bd>
    Modo no interactivo; solo ejecuta si <nombre_bd> coincide exactamente con current_database().

  node scripts/db/reset-data-keep-users.mjs --self-test
    Ejecuta pruebas locales de clasificación, FKs y generación SQL sin conectarse a Neon.`);
}

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env) || !process.env[key]) {
      process.env[key] = value;
    }
  }
}

function getConnectionString() {
  loadEnvFile(path.join(ROOT_DIR, ".env.local"));
  loadEnvFile(path.join(ROOT_DIR, ".env"));

  const directUrl =
    process.env.DIRECT_DATABASE_URL?.trim() ||
    process.env.DATABASE_URL_UNPOOLED?.trim();
  const pooledUrl = process.env.DATABASE_URL?.trim();

  if (directUrl) {
    return {
      url: directUrl,
      source: process.env.DIRECT_DATABASE_URL?.trim()
        ? "DIRECT_DATABASE_URL"
        : "DATABASE_URL_UNPOOLED",
    };
  }
  if (pooledUrl) {
    console.warn(
      "[neon-reset] Aviso: DIRECT_DATABASE_URL no está definida; usando DATABASE_URL como respaldo."
    );
    return { url: pooledUrl, source: "DATABASE_URL" };
  }

  console.error(
    "[neon-reset] Error: falta configurar DIRECT_DATABASE_URL (o DATABASE_URL) en .env.local."
  );
  process.exit(1);
}

function normalizeNeonSslUrl(rawUrl) {
  if (rawUrl.includes("localhost") || rawUrl.includes("127.0.0.1")) {
    return rawUrl;
  }
  return rawUrl.replace(/([?&])sslmode=require(?=&|$)/i, "$1sslmode=verify-full");
}

function describeSafeHost(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.port ? `${parsed.hostname}:${parsed.port}` : parsed.hostname;
  } catch {
    return "(host no parseable)";
  }
}

async function createConnectedClient() {
  const { url, source } = getConnectionString();
  const normalizedUrl = normalizeNeonSslUrl(url);
  const isLocal =
    normalizedUrl.includes("localhost") || normalizedUrl.includes("127.0.0.1");
  const client = new Client({
    connectionString: normalizedUrl,
    ssl: isLocal ? false : { rejectUnauthorized: true },
  });
  await client.connect();
  return { client, source, safeHost: describeSafeHost(normalizedUrl) };
}

async function discoverDatabaseTables(client) {
  const { rows } = await client.query(`
    SELECT schemaname AS schema, tablename AS name
      FROM pg_catalog.pg_tables
     WHERE schemaname NOT IN ('pg_catalog', 'information_schema')
       AND schemaname NOT LIKE 'pg_toast%'
       AND schemaname NOT LIKE 'pg_temp%'
     ORDER BY schemaname, tablename
  `);
  return rows;
}

async function fetchDatabaseForeignKeys(client) {
  const { rows } = await client.query(`
    SELECT
      con.conname AS constraint_name,
      src_ns.nspname || '.' || src.relname AS source_table,
      dst_ns.nspname || '.' || dst.relname AS target_table
    FROM pg_catalog.pg_constraint con
    JOIN pg_catalog.pg_class src ON src.oid = con.conrelid
    JOIN pg_catalog.pg_namespace src_ns ON src_ns.oid = src.relnamespace
    JOIN pg_catalog.pg_class dst ON dst.oid = con.confrelid
    JOIN pg_catalog.pg_namespace dst_ns ON dst_ns.oid = dst.relnamespace
    WHERE con.contype = 'f'
      AND src_ns.nspname NOT IN ('pg_catalog', 'information_schema')
      AND dst_ns.nspname NOT IN ('pg_catalog', 'information_schema')
    ORDER BY source_table, target_table, constraint_name
  `);
  return rows.map((r) => ({
    constraintName: r.constraint_name,
    sourceTable: r.source_table,
    targetTable: r.target_table,
  }));
}

async function countRowsByTable(client, tables) {
  const counts = new Map();
  if (tables.length === 0) return counts;

  const parts = tables.map((t) => {
    const quoted = quoteQualifiedTable(t.schema, t.name);
    return `SELECT '${t.fqname}' AS fqname, count(*)::bigint AS total FROM ${quoted}`;
  });
  const { rows } = await client.query(parts.join("\nUNION ALL\n"));
  for (const row of rows) {
    counts.set(row.fqname, BigInt(row.total));
  }
  return counts;
}

function sumCounts(tables, countsMap) {
  let total = 0n;
  for (const t of tables) {
    total += countsMap.get(t.fqname) ?? 0n;
  }
  return total;
}

function formatTableList(tables, countsMap) {
  const maxNameLen = tables.reduce((m, t) => Math.max(m, t.fqname.length), 0);
  return tables
    .map((t) => {
      const count = countsMap.get(t.fqname) ?? 0n;
      const marker = count > 0n ? "*" : " ";
      return `  ${marker} ${t.fqname.padEnd(maxNameLen)}  ${count.toString().padStart(8)} fila(s)`;
    })
    .join("\n");
}

function runSelfTest() {
  // 1. Validación de argumentos CLI
  assert.deepEqual(parseCliArgs([]), {
    execute: false,
    dryRun: true,
    clearSessions: false,
    yes: false,
    confirmDb: null,
    selfTest: false,
    help: false,
  });
  assert.equal(parseCliArgs(["--execute"]).execute, true);
  assert.equal(parseCliArgs(["--execute"]).dryRun, false);
  assert.equal(parseCliArgs(["--clear-sessions"]).clearSessions, true);
  assert.throws(() => parseCliArgs(["--unknown-flag"]), /desconocido/i);
  assert.throws(() => parseCliArgs(["--yes"]), /--execute/i);
  assert.throws(() => parseCliArgs(["--execute", "--yes"]), /--confirm-db/i);
  assert.throws(() => parseCliArgs(["--confirm-db", "neondb"]), /--execute/i);

  // 2. Validación de generación SQL segura y sin CASCADE
  const sampleSql = buildTruncateSql([
    { schema: "public", name: "enrollments" },
    { schema: "workflows", name: "workflow_runs" },
  ]);
  assert.equal(
    sampleSql,
    'TRUNCATE TABLE "public"."enrollments", "workflows"."workflow_runs" RESTART IDENTITY RESTRICT'
  );
  assert.equal(/\bCASCADE\b/i.test(sampleSql), false);
  assert.throws(
    () => buildTruncateSql([{ schema: "public", name: "users; DROP TABLE users" }]),
    /no válido/i
  );

  // 3. Validación contra las migraciones reales del repositorio
  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => /^\d+_.*\.sql$/i.test(f))
    .sort((a, b) => a.localeCompare(b));

  const tableSet = new Map();
  tableSet.set("siga_internal.schema_migrations", {
    schema: "siga_internal",
    name: "schema_migrations",
  });

  const createTableRe =
    /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([a-z_][a-z0-9_]*)\.([a-z_][a-z0-9_]*)\s*\(/gi;
  const dropTableRe =
    /DROP\s+TABLE\s+(?:IF\s+EXISTS\s+)?([a-z_][a-z0-9_]*)\.([a-z_][a-z0-9_]*)/gi;

  for (const file of files) {
    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");
    for (const match of sql.matchAll(createTableRe)) {
      const schema = match[1].toLowerCase();
      const name = match[2].toLowerCase();
      tableSet.set(`${schema}.${name}`, { schema, name });
    }
    for (const match of sql.matchAll(dropTableRe)) {
      const schema = match[1].toLowerCase();
      const name = match[2].toLowerCase();
      tableSet.delete(`${schema}.${name}`);
    }
  }

  const discovered = [...tableSet.values()];
  const defaultPlan = classifyTables(discovered, { clearSessions: false });
  const clearSessionsPlan = classifyTables(discovered, { clearSessions: true });

  const defaultPreservedNames = new Set(defaultPlan.preserved.map((t) => t.fqname));
  const defaultTargetNames = new Set(defaultPlan.targets.map((t) => t.fqname));

  // Todas las tablas core + sesiones deben preservarse por defecto
  for (const fq of [...CORE_PRESERVED_TABLES, ...AUTH_SESSION_TABLES]) {
    assert.ok(defaultPreservedNames.has(fq), `Debe preservarse por defecto: ${fq}`);
    assert.ok(!defaultTargetNames.has(fq), `No debe truncarse por defecto: ${fq}`);
  }

  // Con --clear-sessions, auth_session y auth_verification pasan a targets, pero las core siguen intactas
  const csPreservedNames = new Set(clearSessionsPlan.preserved.map((t) => t.fqname));
  const csTargetNames = new Set(clearSessionsPlan.targets.map((t) => t.fqname));
  for (const fq of CORE_PRESERVED_TABLES) {
    assert.ok(csPreservedNames.has(fq), `Debe preservarse siempre: ${fq}`);
  }
  for (const fq of AUTH_SESSION_TABLES) {
    assert.ok(csTargetNames.has(fq), `Debe truncarse con --clear-sessions: ${fq}`);
  }

  // siga_internal.schema_migrations nunca aparece ni en preserved ni en targets
  assert.ok(!defaultPreservedNames.has("siga_internal.schema_migrations"));
  assert.ok(!defaultTargetNames.has("siga_internal.schema_migrations"));

  // Tablas operativas y de auditoría deben estar en targets
  for (const expectedTarget of [
    "public.enrollments",
    "public.student_scores",
    "public.grade_audit_logs",
    "public.profile_audit_logs",
    "public.school_announcements",
    "public.student_portfolios",
    "public.subjects",
    "public.curriculum_subjects",
    "workflows.workflow_runs",
  ]) {
    assert.ok(defaultTargetNames.has(expectedTarget), `Falta en targets: ${expectedTarget}`);
  }

  // 4. Chequeo de detección de FKs bloqueantes
  const fakeFks = [
    {
      constraintName: "fk_user_roles_role",
      sourceTable: "public.user_roles",
      targetTable: "public.roles",
    },
    {
      constraintName: "fk_user_roles_mencion",
      sourceTable: "public.user_roles",
      targetTable: "public.menciones",
    },
    {
      constraintName: "fk_enrollments_user",
      sourceTable: "public.enrollments",
      targetTable: "public.users",
    },
  ];
  assert.equal(findBlockingForeignKeys(fakeFks, defaultPlan.targets).length, 0);

  // Si alguien intentara truncar public.menciones sin truncar public.user_roles, debe bloquearse
  const brokenTargets = [...defaultPlan.targets, { fqname: "public.menciones" }];
  assert.equal(findBlockingForeignKeys(fakeFks, brokenTargets).length, 1);

  console.log(
    `[neon-reset] Self-test aprobado: ${defaultPlan.preserved.length} tablas preservadas, ` +
      `${defaultPlan.targets.length} tablas operativas detectadas (${files.length} migraciones inspeccionadas).`
  );
}

async function confirmExecution(dbName, opts) {
  if (opts.yes) {
    if (opts.confirmDb !== dbName) {
      console.error(
        `[neon-reset] Cancelado: --confirm-db "${opts.confirmDb}" no coincide con la base de datos activa "${dbName}".`
      );
      process.exit(1);
    }
    return true;
  }

  if (!process.stdin.isTTY) {
    console.error(
      `[neon-reset] Error: stdin no es interactivo. Para ejecutar sin TTY usa: --execute --yes --confirm-db ${dbName}`
    );
    process.exit(1);
  }

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  try {
    const answer = await rl.question(
      `\nEscribe exactamente el nombre de la base de datos ("${dbName}") para confirmar la eliminación: `
    );
    return answer.trim() === dbName;
  } finally {
    rl.close();
  }
}

async function runReset(opts) {
  const { client, source, safeHost } = await createConnectedClient();
  try {
    const { rows: metaRows } = await client.query(
      "SELECT current_database() AS db, current_user AS usr"
    );
    const dbName = metaRows[0].db;
    const dbUser = metaRows[0].usr;
    const neonBranch = process.env.NEON_BRANCH?.trim() || "(no especificada)";

    console.log("========================================================================");
    console.log(
      opts.execute
        ? " S.I.G.A. — LIMPIEZA DE DATOS NEON (MODO EJECUCIÓN)"
        : " S.I.G.A. — LIMPIEZA DE DATOS NEON (SIMULACIÓN / --dry-run)"
    );
    console.log("========================================================================");
    console.log(`  Origen env : ${source}`);
    console.log(`  Host       : ${safeHost}`);
    console.log(`  Base datos : ${dbName}`);
    console.log(`  Usuario PG : ${dbUser}`);
    console.log(`  Rama Neon  : ${neonBranch}`);
    console.log(
      `  Sesiones   : ${opts.clearSessions ? "SE LIMPIARÁN (--clear-sessions)" : "Se conservan"}`
    );

    if (
      neonBranch.toLowerCase() === "main" ||
      neonBranch.toLowerCase() === "production" ||
      process.env.NODE_ENV === "production"
    ) {
      console.warn(
        "\n[AVISO CRÍTICO] Estás apuntando a una rama principal/producción. " +
          "Se recomienda crear primero una rama o snapshot de respaldo en Neon."
      );
    }

    const discovered = await discoverDatabaseTables(client);
    const { preserved, targets } = classifyTables(discovered, {
      clearSessions: opts.clearSessions,
    });

    if (targets.length === 0) {
      console.log("\n[neon-reset] No se encontraron tablas operativas para vaciar.");
      return;
    }

    const foreignKeys = await fetchDatabaseForeignKeys(client);
    const blockingFks = findBlockingForeignKeys(foreignKeys, targets);
    if (blockingFks.length > 0) {
      console.error(
        "\n[neon-reset] Operación abortada: existen claves foráneas desde tablas preservadas hacia tablas destino:"
      );
      for (const fk of blockingFks) {
        console.error(
          `  - ${fk.sourceTable} -> ${fk.targetTable} (constraint: ${fk.constraintName})`
        );
      }
      process.exit(1);
    }

    const allTables = [...preserved, ...targets];
    const counts = await countRowsByTable(client, allTables);
    const totalPreservedRows = sumCounts(preserved, counts);
    const totalTargetRows = sumCounts(targets, counts);

    console.log(`\nTablas PRESERVADAS (${preserved.length} tablas · ${totalPreservedRows} filas intactas):`);
    console.log(formatTableList(preserved, counts));
    console.log("  (Además se excluye íntegramente el esquema interno siga_internal.*)");

    console.log(`\nTablas A VACIAR (${targets.length} tablas · ${totalTargetRows} filas a eliminar):`);
    console.log(formatTableList(targets, counts));

    if (!opts.execute) {
      console.log("\n[neon-reset] Simulación completada (0 filas modificadas).");
      console.log(
        "Para aplicar esta limpieza realmente, ejecuta:\n  npm run db:reset-data -- --execute"
      );
      return;
    }

    const confirmed = await confirmExecution(dbName, opts);
    if (!confirmed) {
      console.log("\n[neon-reset] Operación cancelada por el usuario (0 filas modificadas).");
      return;
    }

    const truncateSql = buildTruncateSql(targets);

    await client.query("BEGIN");
    try {
      await client.query("SET LOCAL lock_timeout = '10s'");
      await client.query("SET LOCAL statement_timeout = '60s'");
      await client.query("SELECT set_config('request.jwt.claim.role', 'service_role', true)");

      const beforePreserved = await countRowsByTable(client, preserved);
      await client.query(truncateSql);
      const afterPreserved = await countRowsByTable(client, preserved);
      const afterTargets = await countRowsByTable(client, targets);

      for (const tbl of preserved) {
        const before = beforePreserved.get(tbl.fqname) ?? 0n;
        const after = afterPreserved.get(tbl.fqname) ?? 0n;
        if (before !== after) {
          throw new Error(
            `Invariante violado en tabla preservada ${tbl.fqname}: antes=${before}, después=${after}.`
          );
        }
      }

      for (const tbl of targets) {
        const remaining = afterTargets.get(tbl.fqname) ?? 0n;
        if (remaining !== 0n) {
          throw new Error(
            `La tabla destino ${tbl.fqname} conservó ${remaining} fila(s) tras TRUNCATE.`
          );
        }
      }

      await client.query("COMMIT");

      const finalPreservedRows = sumCounts(preserved, afterPreserved);
      console.log(
        `\n[neon-reset] ✓ Limpieza completada con éxito en "${dbName}": ` +
          `${targets.length} tabla(s) vaciadas (${totalTargetRows} filas eliminadas), ` +
          `${preserved.length} tabla(s) preservadas intactas (${finalPreservedRows} filas).`
      );
      console.log(
        "[neon-reset] Nota: si deseas recargar catálogos MPPE (materias, mallas y aranceles base) " +
          "sin tocar los usuarios, ejecuta: npm run db:seed"
      );
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    }
  } finally {
    await client.end();
  }
}

try {
  const opts = parseCliArgs(process.argv.slice(2));
  if (opts.help) {
    printUsage();
  } else if (opts.selfTest) {
    runSelfTest();
  } else {
    await runReset(opts);
  }
} catch (err) {
  console.error("[neon-reset] Operación fallida:", err?.message || err);
  process.exit(1);
}
