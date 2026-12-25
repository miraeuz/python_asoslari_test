import { telegramConfig, telegramConfigured } from "@/config/telegram";

const cfg = telegramConfig;

/* ───────── helpers ───────── */
const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
async function sha256(text: string) {
  return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
}

/** Uniform random code of `len` digits (rejection sampling — no modulo bias). */
export function randomCode(len = cfg.codeLength) {
  let out = "";
  const buf = new Uint32Array(1);
  while (out.length < len) {
    crypto.getRandomValues(buf);
    if (buf[0] >= 4_294_967_290) continue; // 4294967290 = 429496729 · 10
    out += String(buf[0] % 10);
  }
  return out;
}

async function tgPost(method: string, body: URLSearchParams | FormData): Promise<{ ok: boolean; description?: string }> {
  try {
    // urlencoded / multipart bodies are "simple" requests → no CORS preflight
    const res = await fetch(`${cfg.apiBase}/bot${cfg.botToken}/${method}`, { method: "POST", body });
    const json = (await res.json().catch(() => ({}))) as { ok?: boolean; description?: string };
    return { ok: !!json.ok, description: json.description };
  } catch {
    return { ok: false, description: "Tarmoq xatosi" };
  }
}

export const sendText = (text: string) => tgPost("sendMessage", new URLSearchParams({ chat_id: cfg.chatId, text }));

/* ───────── one-time code ───────── */
interface PendingCode {
  hash: string;
  salt: string;
  exp: number;
  tries: number;
  sentAt: number;
}
const readJson = <T>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};
const writeJson = (key: string, v: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* storage unavailable */
  }
};
interface CodeStore {
  pending?: PendingCode;
  consumed: string[];
}
const readStore = (): CodeStore => readJson<CodeStore>(cfg.storageKey, { consumed: [] });

export type SendCodeResult = { ok: true; cooldownMs: number } | { ok: false; reason: "unconfigured" | "cooldown" | "network"; message: string; waitMs?: number };

export async function sendCode(who: string): Promise<SendCodeResult> {
  if (!telegramConfigured()) return { ok: false, reason: "unconfigured", message: "Telegram sozlanmagan — imtihon kodi yuborilmaydi." };
  const store = readStore();
  const now = Date.now();
  if (store.pending && now - store.pending.sentAt < cfg.resendCooldownMs) {
    const waitMs = cfg.resendCooldownMs - (now - store.pending.sentAt);
    return { ok: false, reason: "cooldown", message: `Yangi kodni ${Math.ceil(waitMs / 1000)} soniyadan keyin soʻrang.`, waitMs };
  }
  const code = randomCode();
  const salt = randomCode(16);
  const hash = await sha256(`${salt}:${code}`);
  const r = await sendText(`🔐 Imtihon kodi: ${code}\n👤 ${who}\n⏳ ${Math.round(cfg.codeTtlMs / 60000)} daqiqa amal qiladi, bir marta ishlatiladi.`);
  if (!r.ok) return { ok: false, reason: "network", message: `Kod yuborilmadi: ${r.description ?? "xato"}. Botga /start yuborilganini tekshiring.` };
  writeJson(cfg.storageKey, { ...store, pending: { hash, salt, exp: now + cfg.codeTtlMs, tries: 0, sentAt: now } } satisfies CodeStore);
  return { ok: true, cooldownMs: cfg.resendCooldownMs };
}

export type VerifyResult = { ok: true } | { ok: false; reason: "none" | "expired" | "locked" | "wrong" | "used"; triesLeft?: number; message: string };

export async function verifyCode(input: string): Promise<VerifyResult> {
  const store = readStore();
  const p = store.pending;
  if (!p) return { ok: false, reason: "none", message: "Avval kod soʻrang." };
  if (Date.now() > p.exp) {
    writeJson(cfg.storageKey, { ...store, pending: undefined });
    return { ok: false, reason: "expired", message: "Kod muddati tugadi. Yangi kod soʻrang." };
  }
  if (p.tries >= cfg.maxTries) return { ok: false, reason: "locked", message: "Urinishlar tugadi. Yangi kod soʻrang." };
  const hash = await sha256(`${p.salt}:${input.trim()}`);
  if (store.consumed.includes(p.hash)) return { ok: false, reason: "used", message: "Bu kod allaqachon ishlatilgan." };
  if (hash !== p.hash) {
    const tries = p.tries + 1;
    writeJson(cfg.storageKey, { ...store, pending: { ...p, tries } });
    const triesLeft = cfg.maxTries - tries;
    return { ok: false, reason: "wrong", triesLeft, message: triesLeft > 0 ? `Kod notoʻgʻri. Yana ${triesLeft} ta urinish.` : "Urinishlar tugadi. Yangi kod soʻrang." };
  }
  // success → consume (one time only)
  writeJson(cfg.storageKey, { pending: undefined, consumed: [...store.consumed, p.hash].slice(-50) });
  return { ok: true };
}

/* ───────── result delivery (idempotent outbox) ───────── */
interface OutboxEntry {
  messageSent?: boolean;
  fileSent?: boolean;
}
type Outbox = Record<string, OutboxEntry>;

export const outboxState = (attemptId: string): OutboxEntry => readJson<Outbox>(cfg.outboxKey, {})[attemptId] ?? {};
const patchOutbox = (attemptId: string, patch: OutboxEntry) => {
  const box = readJson<Outbox>(cfg.outboxKey, {});
  box[attemptId] = { ...box[attemptId], ...patch };
  writeJson(cfg.outboxKey, box);
};

export type DeliveryStatus = "idle" | "sending" | "sent" | "failed" | "unconfigured";

/** Sends the summary message and result.json. Each step is retried independently and never sent twice. */
export async function deliverResult(attemptId: string, text: string, json: string, filename: string): Promise<DeliveryStatus> {
  if (!telegramConfigured()) return "unconfigured";
  let state = outboxState(attemptId);
  if (!state.messageSent) {
    const r = await sendText(text);
    if (r.ok) patchOutbox(attemptId, { messageSent: true });
  }
  state = outboxState(attemptId);
  if (!state.fileSent) {
    const form = new FormData();
    form.append("chat_id", cfg.chatId);
    form.append("document", new Blob([json], { type: "application/json" }), filename);
    const r = await tgPost("sendDocument", form);
    if (r.ok) patchOutbox(attemptId, { fileSent: true });
  }
  state = outboxState(attemptId);
  return state.messageSent && state.fileSent ? "sent" : "failed";
}
