const pages = new Set(["home", "rov", "momo", "camera", "gps", "sumo", "cleaner", "lora", "crawler", "local-ai", "dog", "line", "vision", "vrchat", "nfc"]);
const revisitSeconds = 30 * 60;
const maxBodyBytes = 8192;

class ApiError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
  }
}

function check(condition, status, code) {
  if (!condition) throw new ApiError(status, code);
}

function response(status, data, origin) {
  const headers = {
    "Cache-Control": "no-store",
    "Vary": "Origin",
    "X-Content-Type-Options": "nosniff"
  };
  if (origin) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
    headers["Access-Control-Allow-Headers"] = "Content-Type, Cache-Control, Pragma";
    headers["Access-Control-Max-Age"] = "600";
  }
  if (status === 204) return new Response(null, { status, headers });
  return Response.json(data, { status, headers });
}

async function readJson(request) {
  check(request.headers.get("Content-Type")?.split(";")[0].trim() === "application/json", 415, "json_required");
  check(Number(request.headers.get("Content-Length") || 0) <= maxBodyBytes, 413, "body_too_large");
  const reader = request.body?.getReader();
  check(reader, 400, "invalid_input");
  const bytes = new Uint8Array(maxBodyBytes);
  let length = 0;
  for (;;) {
    const chunk = await reader.read();
    if (chunk.done) break;
    if (length + chunk.value.length > bytes.length) {
      await reader.cancel();
      throw new ApiError(413, "body_too_large");
    }
    bytes.set(chunk.value, length);
    length += chunk.value.length;
  }
  let obj;
  try { obj = JSON.parse(new TextDecoder().decode(bytes.subarray(0, length))); }
  catch { throw new ApiError(400, "invalid_input"); }
  check(obj && typeof obj === "object" && !Array.isArray(obj), 400, "invalid_input");
  return obj;
}

async function digest(text) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
}

async function summary(env) {
  const [total, visits, notes] = await env.DB.batch([
    env.DB.prepare("SELECT COUNT(*) AS total FROM visitors"),
    env.DB.prepare(`SELECT entry_page AS page, (last_seen / 60) * 60 AS at
                    FROM visitors ORDER BY last_seen DESC, browser_hash LIMIT 5`),
    env.DB.prepare(`SELECT note_page AS page, nickname, note, (note_at / 60) * 60 AS at
                    FROM visitors WHERE note <> '' ORDER BY note_at DESC, browser_hash LIMIT 5`)
  ]);
  return { total: total.results[0].total, visits: visits.results, notes: notes.results };
}

async function myRecord(db, key, now) {
  const row = await db.prepare(`SELECT last_seen, note, nickname FROM visitors WHERE browser_hash = ?`).bind(key).first();
  return {
    current: Boolean(row && row.last_seen > now - revisitSeconds),
    note: row?.note || "",
    nickname: row?.nickname || ""
  };
}

function cleanText(text, limit) {
  check(typeof text === "string", 400, "invalid_text");
  const normalized = text.normalize("NFC").trim().replace(/\s+/gu, " ");
  check(!/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(normalized) &&
        Array.from(normalized).length <= limit, 400, "invalid_text");
  return normalized;
}

async function recordAction(env, body, path, key, now) {
  check(pages.has(body.page), 400, "invalid_page");
  const db = env.DB;
  let update;
  let note, nickname;
  if (path === "/v1/visit") {
    update = db.prepare(`INSERT INTO visitors (browser_hash, first_seen, last_seen, entry_page)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(browser_hash) DO UPDATE SET last_seen = excluded.last_seen, entry_page = excluded.entry_page
        WHERE visitors.last_seen <= ?`).bind(key, now, now, body.page, now - revisitSeconds);
  } else {
    note = cleanText(body.note, 100);
    nickname = note ? cleanText(body.nickname, 18) : "";
    update = db.prepare(`UPDATE visitors SET nickname = ?, note = ?, note_page = ?, note_at = ?
        WHERE browser_hash = ? AND (note_at <= ? OR ? = '')
          AND (note <> ? OR nickname <> ? OR note_page <> ?)`).bind(
      nickname, note, note ? body.page : "", now, key, now - 60, note,
      note, nickname, note ? body.page : ""
    );
  }
  const [write] = await db.batch([update]);
  if (path === "/v1/note" && write.meta.changes === 0) {
    const row = await db.prepare("SELECT note, nickname, note_page FROM visitors WHERE browser_hash = ?").bind(key).first();
    check(row, 403, "visit_first");
    check(row.note === note && row.nickname === nickname && row.note_page === (note ? body.page : ""), 429, "note_cooldown");
  }
  return { ok: true };
}

export default {
  async fetch(request, env) {
    let cors = null;
    try {
      const origin = new URL(env.SITE_ORIGIN).origin;
      const requester = request.headers.get("Origin");
      check(!requester || requester === origin, 403, "origin_denied");
      if (requester === origin) cors = origin;
      check(env.DB, 503, "not_configured");
      const path = new URL(request.url).pathname.replace(/\/$/, "");
      const read = path === "/v1/summary";
      check(read || ["/v1/me", "/v1/visit", "/v1/note"].includes(path), 404, "unknown_route");
      if (request.method === "OPTIONS") return response(204, null, cors);
      check(request.method === (read ? "GET" : "POST"), 405, "method_not_allowed");
      if (read) return response(200, await summary(env), cors);
      check(requester === origin, 403, "origin_denied");
      const body = await readJson(request);
      check(typeof body.browserKey === "string" && /^[a-f0-9]{64}$/.test(body.browserKey), 400, "invalid_browser");
      const key = await digest(body.browserKey);
      const now = Math.floor(Date.now() / 1000);
      if (path === "/v1/me") return response(200, await myRecord(env.DB, key, now), cors);
      return response(200, await recordAction(env, body, path, key, now), cors);
    } catch (error) {
      const known = error instanceof ApiError;
      return response(known ? error.status : 503, { error: known ? error.message : "service_unavailable" }, cors);
    }
  }
};
