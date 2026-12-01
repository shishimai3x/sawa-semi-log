import { Hono } from "hono";
import { getCookie } from "hono/cookie";
import * as A from "./auth";
import * as U from "./ui";
import { renderTimeline, renderCalendar, renderActivity, renderNewActivity, renderMe, renderAdmin, renderPublish, renderGuide } from "./pages";

export type Env = {
  DB: D1Database;
  PHOTOS: R2Bucket;
  ASSETS: Fetcher;
  APP_NAME: string;
  MEMBER_COUNT: string;
  ENVIRONMENT: string;
  MAIL_FROM: string;
  SESSION_SECRET?: string;
  RESEND_API_KEY?: string;
};

type Vars = { user: U.User | null };
const app = new Hono<{ Bindings: Env; Variables: Vars }>();

const now = () => new Date().toISOString();
const secretOf = (env: Env) => env.SESSION_SECRET || "dev-only-insecure-secret-change-me";
const isSecure = (c: any) => new URL(c.req.url).protocol === "https:";
const members = (env: Env) => Math.max(1, Number(env.MEMBER_COUNT) || 7);

/* ── セッション読み込み ─────────────────────────────── */
app.use("*", async (c, next) => {
  const raw = getCookie(c, A.cookieName());
  const uid = await A.readSession(secretOf(c.env), raw);
  let user: U.User | null = null;
  if (uid) {
    user = await c.env.DB.prepare("SELECT id,name,email,role FROM users WHERE id=? AND is_active=1").bind(uid).first<U.User>();
  }
  c.set("user", user);
  await next();
});

function requireUser(c: any): U.User {
  const u = c.get("user") as U.User | null;
  if (!u) throw new Response(null, { status: 302, headers: { Location: "/login" } });
  return u;
}
function requireEditor(c: any): U.User {
  const u = requireUser(c);
  if (u.role !== "editor" && u.role !== "admin") throw new Response("権限がありません", { status: 403 });
  return u;
}
app.onError((err, c) => {
  if (err instanceof Response) return err;
  console.error(err);
  return c.text("エラーが発生しました", 500);
});

const back = (c: any, path: string, msg?: string) =>
  c.redirect(msg ? `${path}${path.includes("?") ? "&" : "?"}m=${encodeURIComponent(msg)}` : path, 303);

/* ══ 認証 ══════════════════════════════════════════ */
app.get("/", (c) => c.redirect(c.get("user") ? "/app" : "/login", 302));

app.get("/login", (c) => {
  const m = c.req.query("m");
  const sent = c.req.query("sent");
  const dev = c.req.query("dev");
  if (c.get("user")) return c.redirect("/app", 302);
  let body: string;
  if (sent) {
    body = `<h1>リンクを送りました</h1>
      <p class="lede">${U.esc(sent)} 宛にログイン用のリンクを送りました。15分以内に開いてください。<br>届かないときは迷惑メールを確認してください。</p>
      ${dev ? `<div class="devlink"><div class="k">開発モード — メール未設定</div><a href="${U.esc(dev)}">${U.esc(dev)}</a></div>` : ""}
      <p style="margin-top:22px"><a class="linkbtn" href="/login">別のメールアドレスで送る</a></p>`;
  } else {
    body = `<h1>澤ゼミの記録に<br>ログインする</h1>
      <p class="lede">登録されたメールアドレスにログイン用のリンクを送ります。パスワードはありません。</p>
      ${U.flash(m || null, m && m.startsWith("この") ? "err" : "ok")}
      <form method="post" action="/login">
        <div class="field"><label>Email <span class="jp">メールアドレス</span></label>
          <input type="email" name="email" required autocomplete="email" placeholder="you@example.com"></div>
        <button class="btn" type="submit">ログイン用リンクを送る</button>
      </form>`;
  }
  return c.html(U.authLayout(c.env.APP_NAME, body));
});

app.post("/login", async (c) => {
  const form = await c.req.parseBody();
  const email = String(form.email || "").trim().toLowerCase();
  if (!email) return back(c, "/login", "メールアドレスを入力してください");

  const count = await c.env.DB.prepare("SELECT COUNT(*) n FROM users").first<{ n: number }>();
  let user = await c.env.DB.prepare("SELECT id,name,email,role FROM users WHERE email=?").bind(email).first<U.User>();

  // 初回起動: ユーザーが1人もいなければ、最初にログインした人が admin になる
  if (!user && (count?.n ?? 0) === 0) {
    const uid = A.id("u");
    await c.env.DB.prepare("INSERT INTO users (id,email,name,role,created_at) VALUES (?,?,?,'admin',?)")
      .bind(uid, email, email.split("@")[0], now()).run();
    user = { id: uid, name: email.split("@")[0], email, role: "admin" };
  }
  if (!user) return back(c, "/login", "このメールアドレスは登録されていません。運営に招待を頼んでください");

  const token = A.randomToken();
  await c.env.DB.prepare("INSERT INTO login_tokens (token_hash,email,expires_at) VALUES (?,?,?)")
    .bind(await A.sha256hex(token), email, A.tokenExpiry()).run();

  const url = new URL(c.req.url);
  const link = `${url.origin}/auth/callback?token=${token}`;
  const sent = await A.sendMagicLink(c.env, email, link);
  const q = new URLSearchParams({ sent: email });
  if (!sent) {
    // 本番ではリンクを画面に出さない。メールが送れないなら送れないと言う
    if (c.env.ENVIRONMENT === "production")
      return back(c, "/login", "いまメールを送れませんでした。運営に連絡してください");
    q.set("dev", link);
  }
  return c.redirect(`/login?${q}`, 303);
});

app.get("/auth/callback", async (c) => {
  const token = c.req.query("token");
  if (!token) return back(c, "/login", "このリンクは使えません");
  const hash = await A.sha256hex(token);
  const row = await c.env.DB.prepare("SELECT email,expires_at,used_at FROM login_tokens WHERE token_hash=?").bind(hash).first<any>();
  if (!row || row.used_at || row.expires_at < now()) return back(c, "/login", "このリンクは期限切れか、すでに使われています");
  await c.env.DB.prepare("UPDATE login_tokens SET used_at=? WHERE token_hash=?").bind(now(), hash).run();
  const user = await c.env.DB.prepare("SELECT id FROM users WHERE email=? AND is_active=1").bind(row.email).first<{ id: string }>();
  if (!user) return back(c, "/login", "このアカウントは無効です");
  await c.env.DB.prepare("UPDATE users SET last_login_at=? WHERE id=?").bind(now(), user.id).run();
  const value = await A.signSession(secretOf(c.env), user.id);
  c.header("Set-Cookie", A.sessionCookie(value, isSecure(c)));
  return c.redirect("/app", 303);
});

app.post("/logout", (c) => {
  c.header("Set-Cookie", A.clearCookie(isSecure(c)));
  return c.redirect("/login", 303);
});

/* ══ タイムライン ═══════════════════════════════════ */
app.get("/app", async (c) => {
  const user = requireUser(c);
  const filter = c.req.query("filter") || "all";
  const html = await renderTimeline(c.env, user, filter, c.req.query("m") || null, members(c.env));
  return c.html(html);
});

/* ══ カレンダー ═════════════════════════════════════ */
app.get("/app/calendar", async (c) => {
  const user = requireUser(c);
  const t = U.todayISO();
  const y = Number(c.req.query("y")) || Number(t.slice(0, 4));
  const m = Number(c.req.query("mo")) || Number(t.slice(5, 7));
  const sel = c.req.query("d") || null;
  return c.html(await renderCalendar(c.env, user, y, m, sel, c.req.query("m") || null, members(c.env)));
});

/* ══ 活動ログ ═══════════════════════════════════════ */
app.get("/app/activities/new", async (c) => {
  const user = requireUser(c);
  return c.html(renderNewActivity(c.env, user, c.req.query("date") || U.todayISO()));
});

app.post("/app/activities", async (c) => {
  const user = requireUser(c);
  const f = await c.req.parseBody();
  const title = String(f.title || "").trim();
  const summary = String(f.summary || "").trim();
  const date = String(f.date || "").trim() || U.todayISO();
  if (!title || !summary) return back(c, "/app/activities/new", "タイトルと3行要約は必須です");
  const aid = A.id("a");
  await c.env.DB.prepare(
    "INSERT INTO activities (id,date,title,place,summary,kind,visibility,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,'internal',?,?,?)"
  ).bind(aid, date, title, String(f.place || "").trim() || null, summary, String(f.kind || "regular"), user.id, now(), now()).run();

  const vname = String(f.visitor || "").trim();
  if (vname) {
    let v = await c.env.DB.prepare("SELECT id FROM visitors WHERE name=?").bind(vname).first<{ id: string }>();
    if (!v) {
      const vid = A.id("v");
      await c.env.DB.prepare("INSERT INTO visitors (id,name,created_at) VALUES (?,?,?)").bind(vid, vname, now()).run();
      v = { id: vid };
    }
    await c.env.DB.prepare("INSERT OR IGNORE INTO visits (id,visitor_id,activity_id,created_at) VALUES (?,?,?,?)")
      .bind(A.id("vi"), v.id, aid, now()).run();
  }
  return back(c, `/app/activities/${aid}`, "内部のみで保存しました。続けて振り返りを書けます");
});

app.get("/app/activities/:id", async (c) => {
  const user = requireUser(c);
  const html = await renderActivity(c.env, user, c.req.param("id"), c.req.query("m") || null, members(c.env));
  if (!html) return c.notFound();
  return c.html(html);
});

app.post("/app/activities/:id/reflection", async (c) => {
  const user = requireUser(c);
  const aid = c.req.param("id");
  const body = String((await c.req.parseBody()).body || "").trim();
  if (!body) return back(c, `/app/activities/${aid}`, "本文を入力してください");
  const ex = await c.env.DB.prepare("SELECT id FROM reflections WHERE activity_id=? AND user_id=?").bind(aid, user.id).first<{ id: string }>();
  if (ex) {
    await c.env.DB.prepare("UPDATE reflections SET body=?,updated_at=? WHERE id=?").bind(body, now(), ex.id).run();
    return back(c, `/app/activities/${aid}`, "更新しました");
  }
  await c.env.DB.prepare("INSERT INTO reflections (id,activity_id,user_id,body,created_at,updated_at) VALUES (?,?,?,?,?,?)")
    .bind(A.id("r"), aid, user.id, body, now(), now()).run();
  return back(c, `/app/activities/${aid}`, "保存しました。他の人の振り返りが読めます");
});

app.post("/app/activities/:id/learning", async (c) => {
  const user = requireUser(c);
  const aid = c.req.param("id");
  const f = await c.req.parseBody();
  const quote = String(f.quote || "").trim();
  if (!quote) return back(c, `/app/activities/${aid}`, "引用は必須です");
  await c.env.DB.prepare(
    "INSERT INTO learnings (id,activity_id,quote,context,speaker_kind,visibility,created_by,created_at) VALUES (?,?,?,?,?,'internal',?,?)"
  ).bind(A.id("l"), aid, quote, String(f.context || "").trim() || null, String(f.speaker_kind || "sawa"), user.id, now()).run();
  return back(c, `/app/activities/${aid}`, "内部のみで保存しました");
});

app.post("/app/activities/:id/visitor", async (c) => {
  requireUser(c);
  const aid = c.req.param("id");
  const f = await c.req.parseBody();
  const name = String(f.name || "").trim();
  if (!name) return back(c, `/app/activities/${aid}`, "名前は必須です");
  let v = await c.env.DB.prepare("SELECT id FROM visitors WHERE name=?").bind(name).first<{ id: string }>();
  if (!v) {
    const vid = A.id("v");
    await c.env.DB.prepare("INSERT INTO visitors (id,name,org,title,created_at) VALUES (?,?,?,?,?)")
      .bind(vid, name, String(f.org || "").trim() || null, String(f.title || "").trim() || null, now()).run();
    v = { id: vid };
  }
  await c.env.DB.prepare("INSERT OR IGNORE INTO visits (id,visitor_id,activity_id,created_at) VALUES (?,?,?,?)")
    .bind(A.id("vi"), v.id, aid, now()).run();
  return back(c, `/app/activities/${aid}`, "来訪者を追加しました");
});

/* ── 写真 ─────────────────────────────────────────── */
app.post("/app/activities/:id/photos", async (c) => {
  const user = requireUser(c);
  const aid = c.req.param("id");
  if (!c.env.PHOTOS) return back(c, `/app/activities/${aid}`, "写真の保存先（R2）がまだ有効になっていません");
  const body = await c.req.parseBody({ all: true });
  const raw = body["photos"];
  const files = (Array.isArray(raw) ? raw : [raw]).filter((f): f is File => f instanceof File && f.size > 0);
  if (!files.length) return back(c, `/app/activities/${aid}`, "写真が選ばれていません");
  for (const file of files) {
    const pid = A.id("p");
    const key = `${aid}/${pid}`;
    await c.env.PHOTOS.put(key, await file.arrayBuffer(), { httpMetadata: { contentType: file.type || "image/jpeg" } });
    await c.env.DB.prepare(
      "INSERT INTO photos (id,activity_id,r2_key,content_type,consent_checked,visibility,uploaded_by,created_at) VALUES (?,?,?,?,0,'internal',?,?)"
    ).bind(pid, aid, key, file.type || "image/jpeg", user.id, now()).run();
  }
  return back(c, `/app/activities/${aid}`, `${files.length}枚を未確認として追加しました`);
});

app.get("/app/photos/:pid", async (c) => {
  requireUser(c);
  if (!c.env.PHOTOS) return c.notFound();
  const p = await c.env.DB.prepare("SELECT r2_key,content_type FROM photos WHERE id=?").bind(c.req.param("pid")).first<any>();
  if (!p) return c.notFound();
  const obj = await c.env.PHOTOS.get(p.r2_key);
  if (!obj) return c.notFound();
  return new Response(obj.body, {
    headers: { "Content-Type": p.content_type, "Cache-Control": "private, max-age=3600" },
  });
});

app.post("/app/photos/:pid/consent", async (c) => {
  requireEditor(c);
  const pid = c.req.param("pid");
  const p = await c.env.DB.prepare("SELECT activity_id,consent_checked FROM photos WHERE id=?").bind(pid).first<any>();
  if (!p) return c.notFound();
  const next = p.consent_checked ? 0 : 1;
  await c.env.DB.prepare("UPDATE photos SET consent_checked=? WHERE id=?").bind(next, pid).run();
  return back(c, `/app/activities/${p.activity_id}`, next ? "確認済にしました" : "未確認に戻しました");
});

/* ── 公開切替 ─────────────────────────────────────── */
app.get("/app/activities/:id/publish", async (c) => {
  const user = requireEditor(c);
  const html = await renderPublish(c.env, user, c.req.param("id"));
  if (!html) return c.notFound();
  return c.html(html);
});

app.post("/app/activities/:id/publish", async (c) => {
  requireEditor(c);
  const aid = c.req.param("id");
  const a = await c.env.DB.prepare("SELECT visibility FROM activities WHERE id=?").bind(aid).first<any>();
  if (!a) return c.notFound();
  const next = a.visibility === "public" ? "internal" : "public";
  await c.env.DB.prepare("UPDATE activities SET visibility=?,updated_at=? WHERE id=?").bind(next, now(), aid).run();
  return back(c, `/app/activities/${aid}`, next === "public" ? "公開面に出しました" : "公開を取り消しました");
});

/* ══ 自分 / 運営 / ガイド ═══════════════════════════ */
app.get("/app/me", async (c) => c.html(await renderMe(c.env, requireUser(c), c.req.query("m") || null, members(c.env))));
app.get("/app/guide", (c) => c.html(renderGuide(c.env, requireUser(c))));

app.get("/app/admin", async (c) => c.html(await renderAdmin(c.env, requireEditor(c), c.req.query("m") || null)));

app.post("/app/admin/invite", async (c) => {
  const user = requireEditor(c);
  if (user.role !== "admin") return back(c, "/app/admin", "招待できるのは管理者だけです");
  const f = await c.req.parseBody();
  const email = String(f.email || "").trim().toLowerCase();
  const name = String(f.name || "").trim() || email.split("@")[0];
  const role = ["member", "editor", "admin"].includes(String(f.role)) ? String(f.role) : "member";
  if (!email) return back(c, "/app/admin", "メールアドレスを入力してください");
  try {
    await c.env.DB.prepare("INSERT INTO users (id,email,name,role,created_at) VALUES (?,?,?,?,?)")
      .bind(A.id("u"), email, name, role, now()).run();
  } catch {
    return back(c, "/app/admin", "そのメールアドレスはすでに登録されています");
  }
  return back(c, "/app/admin", `${name} を招待しました。本人が /login からログインできます`);
});

app.post("/app/admin/schedule", async (c) => {
  requireEditor(c);
  const f = await c.req.parseBody();
  const date = String(f.date || "").trim();
  if (!date) return back(c, "/app/admin", "日付を入力してください");
  await c.env.DB.prepare("INSERT OR REPLACE INTO schedule (date,label,created_at) VALUES (?,?,?)")
    .bind(date, String(f.label || "").trim() || null, now()).run();
  return back(c, "/app/admin", `${date} をゼミ開催日に登録しました`);
});

app.post("/app/admin/schedule/delete", async (c) => {
  requireEditor(c);
  const f = await c.req.parseBody();
  await c.env.DB.prepare("DELETE FROM schedule WHERE date=?").bind(String(f.date || "")).run();
  return back(c, "/app/admin", "開催日を取り消しました");
});

export default app;
