/* Pasta Gallo · puente del bot de Telegram (Cloudflare Pages Function, 10-dic-2026).
   Telegram → POST /telegram (header X-Telegram-Bot-Api-Secret-Token = TG_SECRET)
   → Apps Script {ext:"telegram", raw, u, ts, firma}, firma = HMAC-SHA256 hex(TG_FIRMA, ts + "." + raw).
   Variables de entorno en Cloudflare (Settings › Variables, tipo Secret): TG_SECRET, TG_FIRMA. Nunca en el código. */
const APPS = "https://script.google.com/macros/s/AKfycbyR-cpNUiFhkrM7uOequH9O8ebYC6BSMQPhgf7Io63fx294K1oAoABz6R_8f1PNYWs0ew/exec";

function iguales(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
async function hmacHex(clave, texto) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(clave), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const s = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(texto));
  return [...new Uint8Array(s)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function onRequestPost({ request, env }) {
  if (!env.TG_SECRET || !env.TG_FIRMA) return new Response("no configurado", { status: 503 });
  if (!iguales(request.headers.get("X-Telegram-Bot-Api-Secret-Token") || "", env.TG_SECRET)) return new Response("no", { status: 401 });
  const raw = await request.text();
  if (raw.length > 200000) return new Response("grande", { status: 413 });
  let u;
  try { u = JSON.parse(raw); } catch (e) { return new Response("json", { status: 400 }); }
  const ts = Date.now();
  const firma = await hmacHex(env.TG_FIRMA, ts + "." + raw);
  try {
    const r = await fetch(APPS, { method: "POST", body: JSON.stringify({ ext: "telegram", raw, u, ts, firma }), redirect: "follow" });
    const j = await r.json().catch(() => null);
    // 200 solo si Apps Script lo registró (o ya lo tenía): si no, Telegram reintenta.
    if (j && j.ok) return new Response("ok");
    return new Response("reintentar", { status: 502 });
  } catch (e) {
    return new Response("reintentar", { status: 502 });
  }
}
export function onRequestGet() { return new Response("Pasta Gallo", { status: 200 }); }
