#!/usr/bin/env node
/**
 * S.I.G.A. — Utilidad CLI para crear/vincular un usuario institucional en Neon + Better Auth
 * Uso:
 *   node scripts/db/create-user.mjs --email admin@etcandresbello.org --cedula V12345678 --first "Nombre" --last "Apellido" --role direccion --password "TuClaveSegura123"
 *   node scripts/db/create-user.mjs --self-test
 */

import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { hashPassword } from "better-auth/crypto";
import pg from "pg";

const { Client } = pg;
const ROOT_DIR = process.cwd();
const INSTITUTIONAL_EMAIL_RE = /^[^@\s]+@etcandresbello\.org$/i;

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  for (const rawLine of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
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

function normalizeCedula(raw) {
  if (!raw || typeof raw !== "string") return null;
  const cleaned = raw.trim().toUpperCase().replace(/[\s.-]/g, "");
  if (!cleaned) return null;
  const normalized = /^[0-9]{6,9}$/.test(cleaned) ? `V${cleaned}` : cleaned;
  return /^[VEJ][0-9]{6,9}$/.test(normalized) ? normalized : null;
}

function isValidInstitutionalEmail(email) {
  return typeof email === "string" && INSTITUTIONAL_EMAIL_RE.test(email.trim());
}

function normalizeNeonSslUrl(rawUrl) {
  if (rawUrl.includes("localhost") || rawUrl.includes("127.0.0.1")) {
    return rawUrl;
  }
  return rawUrl.replace(/([?&])sslmode=require(?=&|$)/i, "$1sslmode=verify-full");
}

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--help" || token === "-h") {
      out.help = true;
      continue;
    }
    if (token === "--self-test") {
      out["self-test"] = true;
      continue;
    }
    if (token.startsWith("--")) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith("--")) {
        throw new Error(`La opción ${token} requiere un valor.`);
      }
      out[key] = next;
      i += 1;
    } else {
      throw new Error(`Argumento inesperado: ${token}. Usa --help para ver el formato válido.`);
    }
  }
  return out;
}

function printUsage() {
  console.log(`S.I.G.A. — Crear o vincular usuario institucional en Neon + Better Auth

Uso:
  npm run db:create-user -- --email usuario@etcandresbello.org --cedula V12345678 --first "Nombre" --last "Apellido" --role <rol> [--mencion TELEMATICA|ADUANAS|TURISMO] [--extra-role <rol2>] --password "ClaveMin8Chars"

Notas:
  - Si ingresas solo 6 a 9 dígitos en --cedula (ej. 11511211), se normaliza automáticamente a V11511211.
  - El correo debe pertenecer al dominio institucional @etcandresbello.org.
  - El rol coordinador_mencion requiere --mencion (TELEMATICA, ADUANAS o TURISMO).
  - Usa --self-test para validar la normalización y argumentos sin conectarte a Neon.`);
}

function runSelfTest() {
  assert.equal(normalizeCedula("11511211"), "V11511211");
  assert.equal(normalizeCedula("v-11.511.211"), "V11511211");
  assert.equal(normalizeCedula("E8123456"), "E8123456");
  assert.equal(normalizeCedula("123"), null);
  assert.equal(normalizeCedula("X12345678"), null);

  assert.equal(isValidInstitutionalEmail("docente1@etcandresbello.org"), true);
  assert.equal(isValidInstitutionalEmail("docente1@gmail.com"), false);

  assert.deepEqual(parseArgs(["--help"]), { help: true });
  assert.deepEqual(parseArgs(["--self-test"]), { "self-test": true });
  assert.throws(() => parseArgs(["--cedula"]), /requiere un valor/i);
  assert.throws(() => parseArgs(["--cedula", "--email", "a@b.com"]), /requiere un valor/i);

  console.log("[neon-create-user] Self-test aprobado: normalización de cédula, correo institucional y parser CLI verificados.");
}

let args;
try {
  args = parseArgs(process.argv.slice(2));
} catch (err) {
  console.error(`✗ ${err.message}`);
  process.exit(1);
}

if (args.help) {
  printUsage();
  process.exit(0);
}

if (args["self-test"]) {
  runSelfTest();
  process.exit(0);
}

const email = args.email?.trim().toLowerCase();
const rawCedula = args.cedula;
const cedula = normalizeCedula(rawCedula);
const firstName = args.first?.trim();
const lastName = args.last?.trim();
const roleCode = args.role?.trim().toLowerCase();
const extraRoleCode = args["extra-role"]?.trim().toLowerCase() || null;
const mencionCode = args.mencion?.trim().toUpperCase() || null;
const password = args.password;

if (!email || !rawCedula || !firstName || !lastName || !roleCode || !password) {
  console.error("✗ Faltan argumentos obligatorios.");
  printUsage();
  process.exit(1);
}

if (password.length < 8) {
  console.error("✗ La contraseña debe tener al menos 8 caracteres.");
  process.exit(1);
}

if (!isValidInstitutionalEmail(email)) {
  console.error(
    `✗ Correo institucional inválido (${email}): debe terminar en @etcandresbello.org.`
  );
  process.exit(1);
}

if (!cedula) {
  console.error(
    `✗ Cédula inválida (${rawCedula}): debe tener prefijo V, E o J (o solo dígitos) seguido de 6 a 9 dígitos, ej. 11511211 o V11511211.`
  );
  process.exit(1);
}

if (roleCode === "coordinador_mencion" && !mencionCode) {
  console.error(
    "✗ El rol coordinador_mencion requiere especificar --mencion (TELEMATICA, ADUANAS o TURISMO)."
  );
  process.exit(1);
}

loadEnvFile(path.join(ROOT_DIR, ".env.local"));
loadEnvFile(path.join(ROOT_DIR, ".env"));

const rawUrl =
  process.env.DIRECT_DATABASE_URL?.trim() ||
  process.env.DATABASE_URL_UNPOOLED?.trim() ||
  process.env.DATABASE_URL?.trim();
if (!rawUrl) {
  console.error("✗ Falta configurar DIRECT_DATABASE_URL o DATABASE_URL en .env.local.");
  process.exit(1);
}

const connectionString = normalizeNeonSslUrl(rawUrl);
const isLocalDb =
  connectionString.includes("localhost") || connectionString.includes("127.0.0.1");
const client = new Client({
  connectionString,
  ssl: isLocalDb ? false : { rejectUnauthorized: true },
});

await client.connect();
try {
  const passwordHash = await hashPassword(password);
  const fullName = `${firstName} ${lastName}`.trim();

  await client.query("BEGIN");
  await client.query("SELECT set_config('request.jwt.claim.role', 'service_role', true)");

  const roleRes = await client.query(
    "SELECT id FROM public.roles WHERE code = $1 AND is_active = true LIMIT 1",
    [roleCode]
  );
  if (roleRes.rows.length === 0) {
    throw new Error(`Rol no encontrado en public.roles: ${roleCode}. Ejecuta primero npm run db:seed.`);
  }
  const roleId = roleRes.rows[0].id;

  let extraRoleId = null;
  if (extraRoleCode && extraRoleCode !== roleCode) {
    const extraRes = await client.query(
      "SELECT id FROM public.roles WHERE code = $1 AND is_active = true LIMIT 1",
      [extraRoleCode]
    );
    if (extraRes.rows.length === 0) {
      throw new Error(`Rol adicional no encontrado en public.roles: ${extraRoleCode}. Ejecuta primero npm run db:seed.`);
    }
    extraRoleId = extraRes.rows[0].id;
  }

  let mencionId = null;
  if (mencionCode) {
    const mencRes = await client.query(
      `SELECT id FROM public.menciones
        WHERE upper(code) = $1 OR upper(name) = $1
        LIMIT 1`,
      [mencionCode]
    );
    if (mencRes.rows.length === 0) {
      throw new Error(`Mención no encontrada en public.menciones: ${mencionCode}`);
    }
    mencionId = mencRes.rows[0].id;
  }

  const existingAuth = await client.query(
    "SELECT id FROM public.auth_user WHERE lower(email) = $1 LIMIT 1",
    [email]
  );
  const authUserId = existingAuth.rows[0]?.id ?? crypto.randomUUID();

  if (existingAuth.rows.length === 0) {
    await client.query(
      `INSERT INTO public.auth_user (id, name, email, "emailVerified", "createdAt", "updatedAt")
       VALUES ($1, $2, $3, true, now(), now())`,
      [authUserId, fullName, email]
    );
  } else {
    await client.query(
      `UPDATE public.auth_user
          SET name = $2,
              "emailVerified" = true,
              "updatedAt" = now()
        WHERE id = $1`,
      [authUserId, fullName]
    );
  }

  const existingAcc = await client.query(
    `SELECT id FROM public.auth_account WHERE "userId" = $1 AND "providerId" = 'credential' LIMIT 1`,
    [authUserId]
  );
  if (existingAcc.rows.length === 0) {
    await client.query(
      `INSERT INTO public.auth_account (id, "accountId", "providerId", "userId", password, "createdAt", "updatedAt")
       VALUES ($1, $2, 'credential', $2, $3, now(), now())`,
      [crypto.randomUUID(), authUserId, passwordHash]
    );
  } else {
    await client.query(
      `UPDATE public.auth_account SET password = $1, "updatedAt" = now() WHERE id = $2`,
      [passwordHash, existingAcc.rows[0].id]
    );
  }

  const existingProfiles = await client.query(
    `SELECT id, cedula, institutional_email
       FROM public.users
      WHERE deleted_at IS NULL
        AND (
          cedula = $1
          OR lower(institutional_email) = $2
          OR auth_user_id = $3::uuid
        )`,
    [cedula, email, authUserId]
  );

  if (existingProfiles.rows.length > 1) {
    throw new Error(
      `Conflicto de identidad: la cédula (${cedula}) y el correo (${email}) ya pertenecen a perfiles distintos existentes.`
    );
  }

  let internalUserId;
  if (existingProfiles.rows.length === 0) {
    const ins = await client.query(
      `INSERT INTO public.users
         (auth_user_id, cedula, first_name, last_name, institutional_email, access_tier, workspace_verified_at, is_active)
       VALUES ($1::uuid, $2, $3, $4, $5, 'verified_workspace', now(), true)
       RETURNING id`,
      [authUserId, cedula, firstName, lastName, email]
    );
    internalUserId = ins.rows[0].id;
  } else {
    internalUserId = existingProfiles.rows[0].id;
    await client.query(
      `UPDATE public.users
          SET auth_user_id = $1::uuid,
              cedula = $2,
              first_name = $3,
              last_name = $4,
              institutional_email = $5,
              access_tier = 'verified_workspace',
              workspace_verified_at = now(),
              is_active = true
        WHERE id = $6::uuid`,
      [authUserId, cedula, firstName, lastName, email, internalUserId]
    );
  }

  const upsertUserRole = async (targetRoleId, targetMencionId) => {
    const existingUr = await client.query(
      `SELECT id FROM public.user_roles
        WHERE user_id = $1::uuid AND role_id = $2::uuid
        LIMIT 1`,
      [internalUserId, targetRoleId]
    );
    if (existingUr.rows.length === 0) {
      await client.query(
        `INSERT INTO public.user_roles (user_id, role_id, mencion_id, is_active, valid_from, valid_until)
         VALUES ($1::uuid, $2::uuid, $3::uuid, true, CURRENT_DATE, NULL)`,
        [internalUserId, targetRoleId, targetMencionId]
      );
    } else {
      await client.query(
        `UPDATE public.user_roles
            SET is_active = true,
                mencion_id = COALESCE($2::uuid, mencion_id),
                valid_from = LEAST(valid_from, CURRENT_DATE),
                valid_until = NULL
          WHERE id = $1::uuid`,
        [existingUr.rows[0].id, targetMencionId]
      );
    }
  };

  await upsertUserRole(roleId, mencionId);
  if (extraRoleId) {
    await upsertUserRole(extraRoleId, null);
  }

  await client.query("COMMIT");
  console.log(
    `✓ Usuario institucional listo en Neon: ${email} (${cedula}) · Rol: ${roleCode}${extraRoleCode ? ` + ${extraRoleCode}` : ""}${mencionCode ? ` · Mención: ${mencionCode}` : ""}`
  );
} catch (err) {
  await client.query("ROLLBACK");
  console.error("✗ Error creando usuario:", err.message);
  process.exit(1);
} finally {
  await client.end();
}
