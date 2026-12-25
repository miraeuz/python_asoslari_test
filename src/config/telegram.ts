/**
 * Telegram settings (exam mode only).
 *
 *  • The bot sends the one-time start code and, at the end, the result to `chatId`
 *    (the teacher's / proctor's chat or a private group).
 *  • Set at BUILD time:  VITE_TG_BOT_TOKEN, VITE_TG_CHAT_ID  (see .env.example).
 *
 * ⚠️ This is a static site: anything in the bundle is readable by students.
 *    Use a dedicated bot that can only post to one private chat, and revoke the
 *    token (BotFather → /revoke) after the exam. The code gate is a speed bump,
 *    not real security — real protection needs a backend.
 */
export const telegramConfig = {
  botToken: (import.meta.env.VITE_TG_BOT_TOKEN as string | undefined) ?? "",
  chatId: (import.meta.env.VITE_TG_CHAT_ID as string | undefined) ?? "",
  apiBase: (import.meta.env.VITE_TG_API_BASE as string | undefined) ?? "https://api.telegram.org",
  codeLength: 6,
  codeTtlMs: 10 * 60_000,
  maxTries: 5,
  resendCooldownMs: 30_000,
  storageKey: "pa-asos:code:v1",
  outboxKey: "pa-asos:outbox:v1",
};

export const telegramConfigured = () => !!telegramConfig.botToken && !!telegramConfig.chatId;
