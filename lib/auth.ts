import { cookies } from "next/headers";
import { sql, type User } from "./db";

/* 認証: メールのマジックリンク / 運営が手渡しする招待リンク（SPEC 8章）
   パスワードを置かないのは、年に数回しか開かない人が確実に忘れるため */

const COOKIE = "sawa_session";
const SESSION_DAYS = 90;
const enc = new TextEncoder();

function b64url(b: ArrayBuffer | Uint8Array): string {
  const u = b instanceof Uint8Array ? b : new Uint8Array(b);
  let s = "";
  for (const x of u) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function unb64url(s: string): Uint8Array<ArrayBuffer> {
  const p = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  const bin = atob(p);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const secret = () => process.env.SESSION_SECRET || "dev-only-insecure-secret-change-me";

async function key(): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", enc.encode(secret()), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
    "verify",
  ]);
}

export async function sha256hex(s: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", enc.encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function randomToken(): string {
  const b = new Uint8Array(32);
  crypto.getRandomValues(b);
  return [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
}

export function newId(prefix: string): string {
  return `${prefix}_${randomToken().slice(0, 20)}`;
}

export async function startSession(userId: string): Promise<void> {
  const exp = Date.now() + SESSION_DAYS * 864e5;
  const payload = `${userId}.${exp}`;
  const sig = await crypto.subtle.sign("HMAC", await key(), enc.encode(payload));
  const value = `${b64url(enc.encode(payload))}.${b64url(sig)}`;
  (await cookies()).set(COOKIE, value, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DAYS * 86400,
  });
}

export async function endSession(): Promise<void> {
  (await cookies()).delete(COOKIE);
}

async function readSessionUserId(): Promise<string | null> {
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return null;
  const [p, s] = raw.split(".");
  if (!p || !s) return null;
  let payload: string;
  try {
    payload = new TextDecoder().decode(unb64url(p));
  } catch {
    return null;
  }
  const ok = await crypto.subtle.verify("HMAC", await key(), unb64url(s), enc.encode(payload));
  if (!ok) return null;
  const [userId, exp] = payload.split(".");
  if (!userId || !exp || Number(exp) < Date.now()) return null;
  return userId;
}

/* 共同開発用のログインバイパス。AUTH_BYPASS=1 のあいだ、誰でも
   「共同開発アカウント」として入れる。URLを知っている人は全員書き込めるので、
   ゼミ生が実際に使いはじめる前に必ず切ること（画面上部に警告バーを出している） */
export const BYPASS_EMAIL = "dev@sawa-semi-log.local";
export const authBypassOn = () => process.env.AUTH_BYPASS === "1";

export async function currentUser(): Promise<User | null> {
  if (authBypassOn()) {
    const rows = (await sql`
      SELECT id, name, email, role FROM users WHERE email = ${BYPASS_EMAIL}`) as User[];
    if (rows[0]) return rows[0];
  }
  const id = await readSessionUserId();
  if (!id) return null;
  const rows = (await sql`SELECT id, name, email, role FROM users WHERE id = ${id} AND is_active`) as User[];
  return rows[0] ?? null;
}

/** ログインリンクを1本発行する。minutes を長くすると運営が手渡しする招待リンクになる */
export async function issueLoginToken(email: string, minutes: number): Promise<string> {
  const token = randomToken();
  const expires = new Date(Date.now() + minutes * 60_000).toISOString();
  await sql`INSERT INTO login_tokens (token_hash, email, expires_at) VALUES (${await sha256hex(token)}, ${email}, ${expires})`;
  return token;
}

export const MAGIC_MINUTES = 15;
export const INVITE_MINUTES = 7 * 24 * 60;

/** Resend が設定されていれば送る。未設定なら false（呼び出し側がどうするか決める） */
export async function sendMagicLink(to: string, url: string): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return false;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.MAIL_FROM ?? "noreply@example.com",
      to,
      subject: "澤ゼミ活動ログ ログイン用リンク",
      text: `下のリンクを開くとログインできます（15分で切れます）。\n\n${url}\n\n心当たりがなければ、このメールは無視してください。`,
    }),
  });
  return res.ok;
}

export const isProduction = () => process.env.APP_ENV === "production";
export const memberCount = () => Math.max(1, Number(process.env.MEMBER_COUNT) || 7);
export const canEdit = (u: User) => u.role === "editor" || u.role === "admin";
