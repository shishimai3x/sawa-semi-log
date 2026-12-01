"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { sql, todayISO } from "./db";
import {
  currentUser,
  endSession,
  issueLoginToken,
  newId,
  sendMagicLink,
  startSession,
  isProduction,
  canEdit,
  MAGIC_MINUTES,
  INVITE_MINUTES,
} from "./auth";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

function back(path: string, msg?: string): never {
  redirect(msg ? `${path}${path.includes("?") ? "&" : "?"}m=${encodeURIComponent(msg)}` : path);
}

async function requireUser() {
  const u = await currentUser();
  if (!u) redirect("/login");
  return u;
}
async function requireEditor() {
  const u = await requireUser();
  if (!canEdit(u)) back("/app", "この操作は運営だけができます");
  return u;
}
async function requireAdmin() {
  const u = await requireUser();
  if (u.role !== "admin") back("/app/admin", "この操作は管理者だけができます");
  return u;
}

async function origin(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/* ══ 認証 ══════════════════════════════════════════ */
export async function requestLogin(_: unknown, form: FormData) {
  const email = str(form, "email").toLowerCase();
  if (!email) back("/login", "メールアドレスを入力してください");

  const [{ n }] = (await sql`SELECT COUNT(*)::int AS n FROM users`) as { n: number }[];
  let rows = (await sql`SELECT id FROM users WHERE email = ${email}`) as { id: string }[];

  // 初回起動時だけ、最初にログインした人が admin になる。以降は招待制
  if (!rows.length && n === 0) {
    await sql`INSERT INTO users (id, email, name, role) VALUES (${newId("u")}, ${email}, ${email.split("@")[0]}, 'admin')`;
    rows = (await sql`SELECT id FROM users WHERE email = ${email}`) as { id: string }[];
  }
  if (!rows.length) back("/login", "このメールアドレスは登録されていません。運営に招待を頼んでください");

  const token = await issueLoginToken(email, MAGIC_MINUTES);
  const link = `${await origin()}/auth/callback?token=${token}`;
  const sent = await sendMagicLink(email, link);

  const q = new URLSearchParams({ sent: email });
  if (!sent) {
    // リンクを要求した人に画面で見せてよいのはローカル開発だけ。
    // 本番で見せると、登録済みのアドレスを知っている人が誰でもそのアカウントに入れてしまう
    if (isProduction()) back("/login", "いまメールを送れません。運営にログインリンクの発行を頼んでください");
    q.set("dev", link);
  }
  redirect(`/login?${q}`);
}

export async function logout() {
  await endSession();
  redirect("/login");
}

/* ══ 活動ログ ═══════════════════════════════════════ */
export async function createActivity(_: unknown, form: FormData) {
  const user = await requireUser();
  const title = str(form, "title");
  const summary = str(form, "summary");
  const date = str(form, "date") || todayISO();
  if (!title || !summary) back("/app/activities/new", "タイトルと3行要約は必須です");

  const id = newId("a");
  await sql`
    INSERT INTO activities (id, date, title, place, summary, created_by)
    VALUES (${id}, ${date}, ${title}, ${str(form, "place") || null}, ${summary}, ${user.id})`;

  const vname = str(form, "visitor");
  if (vname) await attachVisitor(id, vname, null, null);

  revalidatePath("/app");
  back(`/app/activities/${id}`, "内部のみで保存しました。続けて振り返りを書けます");
}

async function attachVisitor(activityId: string, name: string, org: string | null, title: string | null) {
  let rows = (await sql`SELECT id FROM visitors WHERE name = ${name}`) as { id: string }[];
  if (!rows.length) {
    const vid = newId("v");
    await sql`INSERT INTO visitors (id, name, org, title) VALUES (${vid}, ${name}, ${org}, ${title})`;
    rows = [{ id: vid }];
  }
  await sql`
    INSERT INTO visits (id, visitor_id, activity_id) VALUES (${newId("vi")}, ${rows[0].id}, ${activityId})
    ON CONFLICT (visitor_id, activity_id) DO NOTHING`;
}

export async function saveReflection(activityId: string, _: unknown, form: FormData) {
  const user = await requireUser();
  const body = str(form, "body");
  if (!body) back(`/app/activities/${activityId}`, "本文を入力してください");

  const existing = (await sql`
    SELECT id FROM reflections WHERE activity_id = ${activityId} AND user_id = ${user.id}`) as { id: string }[];

  if (existing.length) {
    await sql`UPDATE reflections SET body = ${body}, updated_at = now() WHERE id = ${existing[0].id}`;
    revalidatePath(`/app/activities/${activityId}`);
    back(`/app/activities/${activityId}`, "更新しました");
  }
  await sql`
    INSERT INTO reflections (id, activity_id, user_id, body)
    VALUES (${newId("r")}, ${activityId}, ${user.id}, ${body})`;
  revalidatePath("/app");
  back(`/app/activities/${activityId}`, "保存しました。他の人の振り返りが読めます");
}

export async function addLearning(activityId: string, _: unknown, form: FormData) {
  const user = await requireUser();
  const quote = str(form, "quote");
  if (!quote) back(`/app/activities/${activityId}`, "引用は必須です");
  const kind = ["sawa", "guest", "member"].includes(str(form, "speaker_kind")) ? str(form, "speaker_kind") : "sawa";
  await sql`
    INSERT INTO learnings (id, activity_id, quote, context, speaker_kind, created_by)
    VALUES (${newId("l")}, ${activityId}, ${quote}, ${str(form, "context") || null}, ${kind}, ${user.id})`;
  revalidatePath(`/app/activities/${activityId}`);
  back(`/app/activities/${activityId}`, "内部のみで保存しました");
}

export async function addVisitor(activityId: string, _: unknown, form: FormData) {
  await requireUser();
  const name = str(form, "name");
  if (!name) back(`/app/activities/${activityId}`, "名前は必須です");
  await attachVisitor(activityId, name, str(form, "org") || null, str(form, "title") || null);
  revalidatePath(`/app/activities/${activityId}`);
  back(`/app/activities/${activityId}`, "来訪者を追加しました");
}

/* ── 写真（外部リンク） ───────────────────────────── */
export async function addPhotoLink(activityId: string, _: unknown, form: FormData) {
  const user = await requireUser();
  const raw = str(form, "url");
  if (!raw) back(`/app/activities/${activityId}`, "リンクを入力してください");
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    back(`/app/activities/${activityId}`, "リンクの形式が正しくありません");
  }
  if (url!.protocol !== "https:" && url!.protocol !== "http:")
    back(`/app/activities/${activityId}`, "http(s) のリンクだけ登録できます");

  await sql`
    INSERT INTO photos (id, activity_id, url, label, added_by)
    VALUES (${newId("p")}, ${activityId}, ${url!.toString()}, ${str(form, "label") || null}, ${user.id})`;
  revalidatePath(`/app/activities/${activityId}`);
  back(`/app/activities/${activityId}`, "写真リンクを追加しました（未確認）");
}

export async function togglePhotoConsent(photoId: string) {
  await requireEditor();
  const rows = (await sql`
    UPDATE photos SET consent_checked = NOT consent_checked WHERE id = ${photoId}
    RETURNING activity_id, consent_checked`) as { activity_id: string; consent_checked: boolean }[];
  if (!rows.length) back("/app", "その写真リンクは見つかりません");
  revalidatePath(`/app/activities/${rows[0].activity_id}`);
  back(`/app/activities/${rows[0].activity_id}`, rows[0].consent_checked ? "確認済にしました" : "未確認に戻しました");
}

export async function deletePhotoLink(photoId: string) {
  await requireUser();
  const rows = (await sql`DELETE FROM photos WHERE id = ${photoId} RETURNING activity_id`) as {
    activity_id: string;
  }[];
  if (!rows.length) back("/app", "その写真リンクは見つかりません");
  revalidatePath(`/app/activities/${rows[0].activity_id}`);
  back(`/app/activities/${rows[0].activity_id}`, "写真リンクを外しました");
}

/* ── 公開の切り替え ───────────────────────────────── */
export async function togglePublish(activityId: string) {
  await requireEditor();
  const rows = (await sql`
    UPDATE activities
    SET visibility = CASE WHEN visibility = 'public' THEN 'internal' ELSE 'public' END, updated_at = now()
    WHERE id = ${activityId} RETURNING visibility`) as { visibility: string }[];
  if (!rows.length) back("/app", "その活動は見つかりません");
  revalidatePath("/app");
  back(`/app/activities/${activityId}`, rows[0].visibility === "public" ? "公開面に出しました" : "公開を取り消しました");
}

/* ══ 運営 ═══════════════════════════════════════════ */
export async function inviteMember(_: unknown, form: FormData) {
  await requireAdmin();
  const email = str(form, "email").toLowerCase();
  const name = str(form, "name") || email.split("@")[0];
  const role = ["member", "editor", "admin"].includes(str(form, "role")) ? str(form, "role") : "member";
  if (!email) back("/app/admin", "メールアドレスを入力してください");

  const dup = (await sql`SELECT id FROM users WHERE email = ${email}`) as { id: string }[];
  if (dup.length) back("/app/admin", "そのメールアドレスはすでに登録されています");

  await sql`INSERT INTO users (id, email, name, role) VALUES (${newId("u")}, ${email}, ${name}, ${role})`;
  const token = await issueLoginToken(email, INVITE_MINUTES);
  revalidatePath("/app/admin");
  redirect(`/app/admin?issued=${encodeURIComponent(name)}&token=${token}&fresh=1`);
}

export async function reissueLink(email: string) {
  await requireAdmin();
  const rows = (await sql`SELECT name FROM users WHERE email = ${email} AND is_active`) as { name: string }[];
  if (!rows.length) back("/app/admin", "そのメンバーが見つかりません");
  const token = await issueLoginToken(email, INVITE_MINUTES);
  redirect(`/app/admin?issued=${encodeURIComponent(rows[0].name)}&token=${token}`);
}

export async function renameMember(email: string, _: unknown, form: FormData) {
  await requireAdmin();
  const name = str(form, "name");
  if (!name) back("/app/admin", "表示名を入力してください");
  await sql`UPDATE users SET name = ${name} WHERE email = ${email}`;
  revalidatePath("/app/admin");
  back("/app/admin", `表示名を ${name} に変えました`);
}

export async function addSchedule(_: unknown, form: FormData) {
  await requireEditor();
  const date = str(form, "date");
  if (!date) back("/app/admin", "日付を入力してください");
  await sql`
    INSERT INTO schedule (date, label) VALUES (${date}, ${str(form, "label") || null})
    ON CONFLICT (date) DO UPDATE SET label = EXCLUDED.label`;
  revalidatePath("/app/calendar");
  back("/app/admin", `${date} をゼミ開催日に登録しました`);
}

export async function deleteSchedule(date: string) {
  await requireEditor();
  await sql`DELETE FROM schedule WHERE date = ${date}`;
  revalidatePath("/app/calendar");
  back("/app/admin", "開催日を取り消しました");
}
