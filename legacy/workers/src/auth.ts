/* 認証: メールのマジックリンク + HMAC署名クッキーのセッション
   （SPEC 8章。パスワードを置かないのは、年に数回しか開かない人が確実に忘れるため） */

const enc = new TextEncoder();
const COOKIE = "sawa_session";
const SESSION_DAYS = 90;
const TOKEN_MINUTES = 15;

function b64url(buf: ArrayBuffer | Uint8Array): string {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function unb64url(s: string): Uint8Array {
  const p = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  const bin = atob(p);
  return Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
}

async function key(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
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

export function id(prefix: string): string {
  return prefix + "_" + randomToken().slice(0, 20);
}

/** セッション値 "<userId>.<expiresAtMs>" に署名する */
export async function signSession(secret: string, userId: string): Promise<string> {
  const exp = Date.now() + SESSION_DAYS * 864e5;
  const payload = `${userId}.${exp}`;
  const sig = await crypto.subtle.sign("HMAC", await key(secret), enc.encode(payload));
  return `${b64url(enc.encode(payload))}.${b64url(sig)}`;
}

export async function readSession(secret: string, cookie: string | undefined): Promise<string | null> {
  if (!cookie) return null;
  const [p, s] = cookie.split(".");
  if (!p || !s) return null;
  let payload: string;
  try {
    payload = new TextDecoder().decode(unb64url(p));
  } catch {
    return null;
  }
  const ok = await crypto.subtle.verify("HMAC", await key(secret), unb64url(s), enc.encode(payload));
  if (!ok) return null;
  const [userId, exp] = payload.split(".");
  if (!userId || !exp || Number(exp) < Date.now()) return null;
  return userId;
}

export function sessionCookie(value: string, secure: boolean): string {
  const bits = [
    `${COOKIE}=${value}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${SESSION_DAYS * 86400}`,
  ];
  if (secure) bits.push("Secure");
  return bits.join("; ");
}

export function clearCookie(secure: boolean): string {
  const bits = [`${COOKIE}=`, "Path=/", "HttpOnly", "SameSite=Lax", "Max-Age=0"];
  if (secure) bits.push("Secure");
  return bits.join("; ");
}

export function cookieName(): string {
  return COOKIE;
}

export function tokenExpiry(): string {
  return new Date(Date.now() + TOKEN_MINUTES * 60_000).toISOString();
}

/** 運営が手渡しするリンクの期限。メールより長く持たせる（LINE等で送る前提） */
export function inviteExpiry(): string {
  return new Date(Date.now() + 7 * 864e5).toISOString();
}

/** Resend が設定されていれば送る。未設定なら false を返し、呼び出し側が画面にリンクを出す（開発時） */
export async function sendMagicLink(env: any, to: string, url: string): Promise<boolean> {
  if (!env.RESEND_API_KEY) return false;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: env.MAIL_FROM,
      to,
      subject: "澤ゼミ活動ログ ログイン用リンク",
      text: `下のリンクを開くとログインできます（15分で切れます）。\n\n${url}\n\n心当たりがなければ、このメールは無視してください。`,
    }),
  });
  return res.ok;
}
