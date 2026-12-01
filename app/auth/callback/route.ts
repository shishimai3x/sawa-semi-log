import { NextResponse, type NextRequest } from "next/server";
import { sql } from "@/lib/db";
import { sha256hex, startSession } from "@/lib/auth";

const toLogin = (req: NextRequest, msg: string) =>
  NextResponse.redirect(new URL(`/login?m=${encodeURIComponent(msg)}`, req.url));

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token");
  if (!token) return toLogin(req, "このリンクは使えません");

  const hash = await sha256hex(token);
  const rows = (await sql`
    SELECT email, expires_at, used_at FROM login_tokens WHERE token_hash = ${hash}`) as {
    email: string;
    expires_at: string;
    used_at: string | null;
  }[];

  const row = rows[0];
  if (!row || row.used_at || new Date(row.expires_at) < new Date())
    return toLogin(req, "このリンクは期限切れか、すでに使われています");

  await sql`UPDATE login_tokens SET used_at = now() WHERE token_hash = ${hash}`;

  const users = (await sql`SELECT id FROM users WHERE email = ${row.email} AND is_active`) as { id: string }[];
  if (!users.length) return toLogin(req, "このアカウントは無効です");

  await sql`UPDATE users SET last_login_at = now() WHERE id = ${users[0].id}`;
  await startSession(users[0].id);
  return NextResponse.redirect(new URL("/app", req.url));
}
