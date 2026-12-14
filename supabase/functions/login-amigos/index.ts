// Amigos · Edge Function "login-amigos"
// Verifica usuario/contraseña contra amigos.* con bloqueo (3 intentos => 5 min)
// y devuelve una sesión de Supabase. Mismo patrón que la función "login" de Navidad.
// Desplegar con verificación JWT desactivada (el usuario aún no tiene sesión):
//   supabase functions deploy login-amigos --no-verify-jwt
// Variables: ALLOWED_ORIGINS (p. ej. https://grektquiem.github.io). SUPABASE_URL y
// SUPABASE_SERVICE_ROLE_KEY las entrega Supabase automáticamente a la función.
import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ALLOWED_ORIGINS = (Deno.env.get("ALLOWED_ORIGINS") ?? "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const USERNAME_RE = /^[a-z0-9_]{3,30}$/;

function corsHeaders(origin: string | null): Record<string, string> {
  const allowed = origin && ALLOWED_ORIGINS.includes(origin) ? origin : (ALLOWED_ORIGINS[0] ?? "");
  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

function json(body: unknown, status: number, headers: Record<string, string>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function serviceClient() {
  return createClient(SUPABASE_URL, SERVICE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");
  const headers = corsHeaders(origin);

  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ error: "method" }, 405, headers);
  if (!origin || !ALLOWED_ORIGINS.includes(origin)) return json({ error: "forbidden" }, 403, headers);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json({ error: "invalid" }, 400, headers);
  }

  const raw = body as { username?: unknown; password?: unknown };
  const username = typeof raw.username === "string" ? raw.username.trim().toLowerCase() : "";
  const password = typeof raw.password === "string" ? raw.password : "";

  if (!USERNAME_RE.test(username) || password.length < 1 || password.length > 72) {
    return json({ error: "invalid" }, 401, headers);
  }

  const admin = serviceClient();

  // 1) Verificación + conteo de intentos (atómico en la base de datos, esquema amigos)
  const { data: check, error: checkErr } = await admin.schema("amigos").rpc("app_login_check", {
    p_username: username,
    p_password: password,
  });

  if (checkErr || !check) {
    console.error("amigos.app_login_check", checkErr?.message);
    return json({ error: "server" }, 500, headers);
  }

  if (!check.ok) {
    if (check.error === "locked") {
      return json({ error: "locked", locked_until: check.locked_until }, 429, headers);
    }
    return json({ error: "invalid", remaining: check.remaining ?? null }, 401, headers);
  }

  // 2) Crear la sesión sin enviar correos: enlace mágico generado y canjeado aquí mismo
  const { data: link, error: linkErr } = await admin.auth.admin.generateLink({
    type: "magiclink",
    email: check.email,
  });
  const tokenHash = link?.properties?.hashed_token;
  if (linkErr || !tokenHash) {
    console.error("generateLink", linkErr?.message);
    return json({ error: "server" }, 500, headers);
  }

  const { data: otp, error: otpErr } = await serviceClient().auth.verifyOtp({
    type: "magiclink",
    token_hash: tokenHash,
  });
  if (otpErr || !otp?.session) {
    console.error("verifyOtp", otpErr?.message);
    return json({ error: "server" }, 500, headers);
  }

  return json(
    { access_token: otp.session.access_token, refresh_token: otp.session.refresh_token },
    200,
    headers,
  );
});
