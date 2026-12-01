import * as U from "./ui";

type Env = {
  DB: D1Database; APP_NAME: string; MEMBER_COUNT: string; ENVIRONMENT: string;
};
const esc = U.esc;

/* ── 共通 ───────────────────────────────────────────── */
const page = (env: Env, user: U.User, title: string, current: string, body: string, back?: { href: string; label: string }) =>
  U.layout({ title, appName: env.APP_NAME, user, current, body, back });

const FILTERS = [
  ["all", "すべて"], ["activity", "活動"], ["learning", "学び"], ["photo", "写真"],
] as const;

const TIMELINE_SQL = `
SELECT a.id, a.date, a.title, a.place, a.summary, a.visibility,
  (SELECT COUNT(*) FROM reflections r WHERE r.activity_id=a.id) AS reflection_count,
  (SELECT COUNT(*) FROM photos p WHERE p.activity_id=a.id) AS photo_count,
  (SELECT COUNT(*) FROM learnings l WHERE l.activity_id=a.id) AS learning_count,
  (SELECT COUNT(*) FROM reflections r WHERE r.activity_id=a.id AND r.user_id=?1) AS mine,
  (SELECT group_concat(v.name || CASE WHEN v.org IS NOT NULL AND v.org<>'' THEN '（'||v.org||'）' ELSE '' END, '、')
     FROM visits vi JOIN visitors v ON v.id=vi.visitor_id WHERE vi.activity_id=a.id) AS guests,
  (SELECT l.quote FROM learnings l WHERE l.activity_id=a.id ORDER BY l.created_at LIMIT 1) AS first_quote
FROM activities a ORDER BY a.date DESC, a.created_at DESC`;

/* ══ M1 タイムライン ════════════════════════════════ */
export async function renderTimeline(env: Env, user: U.User, filter: string, msg: string | null, members: number) {
  const acts = (await env.DB.prepare(TIMELINE_SQL).bind(user.id).all<U.ActivityRow>()).results ?? [];
  const solo = (await env.DB.prepare(
    `SELECT id,quote,context,speaker_kind,speaker_name,visibility,activity_id,substr(created_at,1,10) AS date
     FROM learnings WHERE activity_id IS NULL ORDER BY created_at DESC`
  ).all<U.LearningRow & { date: string }>()).results ?? [];

  const todo = acts.filter((a) => !a.mine);
  let body = U.flash(msg);

  if (todo.length) {
    body += `<div class="todo"><div class="h"><span class="dot"></span>未記入の振り返りが ${todo.length}件</div>
      <div class="row">${todo
        .slice(0, 6)
        .map((a) => `<a href="/app/activities/${a.id}"><span class="tnum">${U.mdDate(a.date)}</span>${esc(a.title)}</a>`)
        .join("")}</div></div>`;
  }

  body += `<div class="row" style="margin:16px 0 14px;gap:10px;flex-wrap:wrap">
    <div class="seg"><a href="/app" aria-current="page">タイムライン</a><a href="/app/calendar">カレンダー</a></div>
    <a class="btn sm" href="/app/activities/new" style="margin-left:auto">${U.icon("plus", 15)} 活動ログを追加</a></div>`;

  body += `<div class="chips" style="margin-bottom:16px">${FILTERS.map(
    ([k, label]) =>
      `<a class="chip" href="/app?filter=${k}"${filter === k ? ' aria-current="page"' : ""}>${label}</a>`
  ).join("")}</div>`;

  type Item = { date: string; kind: "a" | "l"; html: string };
  let items: Item[] = [];
  if (filter !== "learning")
    items.push(...acts
      .filter((a) => (filter === "photo" ? a.photo_count > 0 : true))
      .map((a) => ({ date: a.date, kind: "a" as const, html: U.activityCard(a, members) })));
  if (filter === "all" || filter === "learning") {
    items.push(...solo.map((l) => ({ date: l.date, kind: "l" as const, html: U.learnCard(l) })));
    if (filter === "learning")
      items = items.filter((i) => i.kind === "l").concat(
        acts.filter((a) => a.learning_count > 0).map((a) => ({ date: a.date, kind: "a" as const, html: U.activityCard(a, members) }))
      );
  }
  items.sort((x, y) => (x.date < y.date ? 1 : -1));

  if (!acts.length && !solo.length) {
    body += `<div class="card" style="text-align:center;padding:34px 20px">
      <p style="font-size:15px;font-weight:700">まだ活動ログがありません</p>
      <p style="font-size:13px;color:var(--ink-2);margin-top:8px;line-height:1.8">
        最初の1件を追加すると、ここに記録が並びはじめます。<br>必要なのは日付・タイトル・3行要約の3つだけです。</p>
      <div style="max-width:280px;margin:18px auto 0"><a class="btn" href="/app/activities/new">最初の活動ログを追加する</a></div>
    </div>`;
  } else if (!items.length) {
    body += `<p class="empty">この条件の投稿はまだありません。</p>`;
  } else {
    body += `<div class="feed">${items.map((i) => U.railRow(i.date, i.kind, i.html)).join("")}</div>`;
  }

  return page(env, user, "タイムライン", "feed", body);
}

/* ══ M9 カレンダー ══════════════════════════════════ */
export async function renderCalendar(env: Env, user: U.User, y: number, m: number, sel: string | null, msg: string | null, members: number) {
  const first = `${y}-${String(m).padStart(2, "0")}-01`;
  const last = `${y}-${String(m).padStart(2, "0")}-${String(new Date(y, m, 0).getDate()).padStart(2, "0")}`;
  const today = U.todayISO();

  const acts = (await env.DB.prepare(
    `SELECT id,date,title FROM activities WHERE date BETWEEN ? AND ? ORDER BY date`
  ).bind(first, last).all<{ id: string; date: string; title: string }>()).results ?? [];
  const lrn = (await env.DB.prepare(
    `SELECT substr(created_at,1,10) AS date, COUNT(*) n FROM learnings WHERE activity_id IS NULL
     AND substr(created_at,1,10) BETWEEN ? AND ? GROUP BY 1`
  ).bind(first, last).all<{ date: string; n: number }>()).results ?? [];
  const plan = (await env.DB.prepare(`SELECT date FROM schedule WHERE date BETWEEN ? AND ?`).bind(first, last).all<{ date: string }>()).results ?? [];
  const unwritten = (await env.DB.prepare(
    `SELECT a.date FROM activities a WHERE a.date BETWEEN ? AND ?
     AND NOT EXISTS (SELECT 1 FROM reflections r WHERE r.activity_id=a.id AND r.user_id=?)`
  ).bind(first, last, user.id).all<{ date: string }>()).results ?? [];

  const hasAct = new Set(acts.map((a) => a.date));
  const hasLrn = new Set(lrn.map((l) => l.date));
  const planned = new Set(plan.map((p) => p.date));
  const unwrit = new Set(unwritten.map((u) => u.date));

  const prev = m === 1 ? { y: y - 1, m: 12 } : { y, m: m - 1 };
  const next = m === 12 ? { y: y + 1, m: 1 } : { y, m: m + 1 };
  const link = (yy: number, mm: number, d?: string) => `/app/calendar?y=${yy}&mo=${mm}${d ? `&d=${d}` : ""}`;

  let gaps = 0, firstGap: string | null = null;
  const days = new Date(y, m, 0).getDate();
  const lead = new Date(y, m - 1, 1).getDay();

  let grid = "";
  for (let i = 0; i < lead; i++) grid += `<span class="day out"></span>`;
  for (let d = 1; d <= days; d++) {
    const ds = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const a = hasAct.has(ds), l = hasLrn.has(ds), p = planned.has(ds);
    const miss = p && !a;
    if (miss && ds <= today) { gaps++; if (!firstGap) firstGap = ds; }
    let dots = "";
    if (a) dots += `<i class="a"></i>`;
    if (l) dots += `<i class="l"></i>`;
    if (unwrit.has(ds) || (miss && ds <= today)) dots += `<i class="g"></i>`;
    else if (miss) dots += `<i class="p"></i>`;
    const cls = ["day"];
    if (ds === today) cls.push("today");
    if (miss && ds <= today) cls.push("miss");
    if (ds === sel) cls.push("sel");
    if (!a && !l && !p) cls.push("plain");
    grid += `<a class="${cls.join(" ")}" href="${link(y, m, ds)}">${d}<span class="dots">${dots}</span></a>`;
  }

  let body = U.flash(msg);
  body += `<div class="row" style="margin-bottom:16px;gap:10px;flex-wrap:wrap">
    <div class="seg"><a href="/app">タイムライン</a><a href="/app/calendar" aria-current="page">カレンダー</a></div>
    <a class="btn sm" href="/app/activities/new" style="margin-left:auto">${U.icon("plus", 15)} 活動ログを追加</a></div>`;

  if (gaps)
    body += `<div class="todo" style="margin-bottom:16px"><div class="h"><span class="dot"></span>この月に記録の抜けが ${gaps}日</div>
      <div class="row"><a href="${link(y, m, firstGap!)}">抜けている日を見る</a></div></div>`;

  body += `<div class="card"><div class="calbar">
      <div class="mo">${y}. ${String(m).padStart(2, "0")}<em>${m}月</em></div>
      <a class="navb" href="${link(prev.y, prev.m)}" aria-label="前の月">←</a>
      <a class="navb" href="${link(next.y, next.m)}" aria-label="次の月">→</a></div>
    <div class="wk" style="margin-top:14px">${["日", "月", "火", "水", "木", "金", "土"]
      .map((w, i) => `<span${i === 0 || i === 6 ? ' class="s"' : ""}>${w}</span>`).join("")}</div>
    <div class="grid">${grid}</div>
    <div class="legend" style="margin-top:15px;padding-top:14px;border-top:1px solid var(--rule-2)">
      <span><i class="a"></i>活動ログあり</span><span><i class="l"></i>学びのみ</span>
      <span><i class="g"></i>記録の抜け・未記入</span><span><i class="p"></i>この先のゼミ開催日</span></div>
  </div>`;

  /* 選択日 */
  body += `<div style="margin-top:20px">`;
  if (!sel) {
    body += `<p class="empty">日付を選ぶと、その日の記録が出ます。</p>`;
  } else {
    const p = U.dayOf(sel);
    const dayActs = (await env.DB.prepare(TIMELINE_SQL.replace("ORDER BY", "WHERE a.date=?2 ORDER BY"))
      .bind(user.id, sel).all<U.ActivityRow>()).results ?? [];
    const dayLrn = (await env.DB.prepare(
      `SELECT id,quote,context,speaker_kind,speaker_name,visibility,activity_id FROM learnings
       WHERE activity_id IS NULL AND substr(created_at,1,10)=?`
    ).bind(sel).all<U.LearningRow>()).results ?? [];
    const isPlanned = planned.has(sel);

    body += `<div class="spread" style="margin-bottom:12px">
      <b class="tnum" style="font-size:17px;font-weight:700">${p.m}/${p.d}</b>
      ${isPlanned ? U.badge(dayActs.length ? "記録あり" : "ゼミ開催日", dayActs.length ? "pub" : "flag") : ""}</div>`;

    if (dayActs.length) body += `<div class="stack">${dayActs.map((a) => U.activityCard(a, members)).join("")}</div>`;
    if (dayLrn.length) body += `<div class="stack" style="margin-top:12px">${dayLrn.map((l) => U.learnCard(l)).join("")}</div>`;
    if (!dayActs.length) {
      if (isPlanned && sel <= today)
        body += `<div class="gap"><p>この日はゼミがありましたが、活動ログがまだありません。</p>
          <a class="btn danger" href="/app/activities/new?date=${sel}">この日の活動ログを作る</a></div>`;
      else if (isPlanned)
        body += `<p class="empty">この先のゼミ開催日です。終わったらここから活動ログを作れます。</p>`;
      else if (!dayLrn.length)
        body += `<p class="empty">この日の記録はありません。<a class="linkbtn" href="/app/activities/new?date=${sel}">この日の活動ログを作る</a></p>`;
    }
  }
  body += `</div>`;

  return page(env, user, "カレンダー", "cal", body);
}

/* ══ M3 活動ログ作成 ════════════════════════════════ */
export function renderNewActivity(env: Env, user: U.User, date: string) {
  const body = `
  <div class="pagehead"><p class="eyebrow">New activity</p><h1>活動ログを追加</h1>
    <p class="lede">必須は日付・タイトル・3行要約の3つだけ。写真・来訪者・学びは、保存したあとから足せます。</p></div>
  <form class="form" method="post" action="/app/activities" data-draft="new-activity">
    <div class="field"><label>Date <span class="jp">日付</span><span class="req">必須</span></label>
      <input type="date" name="date" value="${esc(date)}" required></div>
    <div class="field"><label>Title <span class="jp">タイトル</span><span class="req">必須</span></label>
      <input type="text" name="title" placeholder="第9回ゼミ" required autocomplete="off"></div>
    <div class="field"><label>Summary <span class="jp">3行要約</span><span class="req">必須</span></label>
      <textarea name="summary" rows="5" required placeholder="何をした&#10;何が起きた&#10;何が残った"></textarea>
      <p class="hint">公開面に出るのはこの3行だけです。</p></div>
    <div class="field"><label>Place <span class="jp">場所</span><span class="opt">任意</span></label>
      <input type="text" name="place" placeholder="教室△△" autocomplete="off"></div>
    <div class="field"><label>Visitor <span class="jp">来訪者</span><span class="opt">任意</span></label>
      <input type="text" name="visitor" placeholder="名前だけでOK" autocomplete="off">
      <p class="hint">所属や役職はあとから足せます。</p></div>
    <div class="formfoot"><span class="saved" data-saved>下書き保存</span>
      <button class="btn" type="submit">保存する</button>
      <a class="btn ghost" href="/app">やめる</a></div>
  </form>`;
  return page(env, user, "活動ログを追加", "feed", body, { href: "/app", label: "タイムラインに戻る" });
}

/* ══ M2 活動詳細 ════════════════════════════════════ */
export async function renderActivity(env: Env, user: U.User, id: string, msg: string | null, members: number) {
  const a = await env.DB.prepare("SELECT * FROM activities WHERE id=?").bind(id).first<any>();
  if (!a) return null;
  const isEditor = user.role === "editor" || user.role === "admin";

  const photos = (await env.DB.prepare("SELECT * FROM photos WHERE activity_id=? ORDER BY created_at").bind(id).all<any>()).results ?? [];
  const visitors = (await env.DB.prepare(
    `SELECT v.*, (SELECT COUNT(*) FROM visits x WHERE x.visitor_id=v.id) AS times
     FROM visits vi JOIN visitors v ON v.id=vi.visitor_id WHERE vi.activity_id=? ORDER BY v.name`
  ).bind(id).all<any>()).results ?? [];
  const learnings = (await env.DB.prepare("SELECT * FROM learnings WHERE activity_id=? ORDER BY created_at").bind(id).all<U.LearningRow>()).results ?? [];
  const refl = (await env.DB.prepare(
    `SELECT r.*, u.name FROM reflections r JOIN users u ON u.id=r.user_id WHERE r.activity_id=? ORDER BY r.created_at DESC`
  ).bind(id).all<any>()).results ?? [];
  const mine = refl.find((r: any) => r.user_id === user.id);
  const unconfirmed = photos.filter((p: any) => !p.consent_checked).length;

  let body = U.flash(msg);
  body += `<div class="dhead">
    ${U.badge(a.visibility === "public" ? "公開中" : "内部のみ", a.visibility === "public" ? "pub" : "int")}
    <h1>${esc(a.title)}</h1>
    <div class="dmeta"><span class="tnum">${U.mdDate(a.date)}</span>
      <span>${esc(a.place || "場所未設定")}</span>
      <span class="tnum">振り返り ${refl.length}/${members}</span></div>
    <p class="dsum">${esc(a.summary)}</p></div>`;

  /* 写真（Google Drive などのリンク） */
  body += `<section class="sec"><div class="shead"><h3>Photos <em>写真</em></h3><span class="cnt">${photos.length}</span></div>
    ${photos.length
      ? `<div class="stack tight">${photos.map((p: any) => {
          let host = "";
          try { host = new URL(p.url).hostname.replace(/^www\./, ""); } catch { host = "リンク"; }
          return `<div class="plink">
            <a class="t" href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">
              <span class="n">${esc(p.label || "写真アルバム")}</span>
              <span class="h">${esc(host)} ↗</span></a>
            ${isEditor
              ? `<form method="post" action="/app/photos/${p.id}/consent"><button class="cs ${p.consent_checked ? "ok" : "no"}" type="submit">${p.consent_checked ? "確認済" : "未確認"}</button></form>
                 <form method="post" action="/app/photos/${p.id}/delete"><button class="x" type="submit" aria-label="外す">×</button></form>`
              : `<span class="cs ${p.consent_checked ? "ok" : "no"}">${p.consent_checked ? "確認済" : "未確認"}</span>`}
          </div>`;
        }).join("")}</div>`
      : `<p class="empty">写真はまだありません。Google Drive や Google フォトのアルバムを共有リンクにして貼ってください。</p>`}
    <details class="disc"><summary>写真リンクを追加</summary>
      <form class="form" method="post" action="/app/activities/${id}/photo-link">
        <div class="field"><label>URL <span class="jp">共有リンク</span><span class="req">必須</span></label>
          <input type="text" name="url" required autocomplete="off" placeholder="https://drive.google.com/...">
          <p class="hint">Drive側で「リンクを知っている人」の共有設定にしてから貼ってください。</p></div>
        <div class="field"><label>Label <span class="jp">ラベル</span><span class="opt">任意</span></label>
          <input type="text" name="label" autocomplete="off" placeholder="第9回ゼミ 当日の写真"></div>
        <button class="btn" type="submit">追加する</button>
      </form></details>
    <p class="whisper" style="margin-top:11px">写り込みの確認フラグは<b>記録だけ</b>です。実際に誰が見られるかは Drive 側の共有設定で決まります。
      確認が済むまで、共有範囲をゼミ内に絞っておいてください。${unconfirmed ? `いま未確認が ${unconfirmed}件あります。` : ""}</p>
  </section>`;

  /* 来訪者 */
  body += `<section class="sec"><div class="shead"><h3>Visitors <em>来訪者</em></h3><span class="cnt">${visitors.length}</span></div>
    ${visitors.length
      ? visitors.map((v: any) => `<div class="vis">${U.avatar(v.name, false, "g")}
          <div><div class="n">${esc(v.name)}</div><div class="o">${esc(v.org || "所属未登録")} / ${esc(v.title || "—")}</div></div>
          <span class="c">${v.times}回目</span></div>`).join("")
      : `<p class="empty">この回の来訪者は登録されていません。</p>`}
    <details class="disc"><summary>来訪者を追加</summary>
      <form class="form" method="post" action="/app/activities/${id}/visitor">
        <div class="field"><label>Name <span class="jp">名前</span><span class="req">必須</span></label>
          <input type="text" name="name" required autocomplete="off" placeholder="名前だけでOK"></div>
        <div class="field"><label>Org <span class="jp">所属</span><span class="opt">任意</span></label><input type="text" name="org" autocomplete="off"></div>
        <div class="field"><label>Title <span class="jp">役職</span><span class="opt">任意</span></label><input type="text" name="title" autocomplete="off"></div>
        <p class="whisper">既定は内部のみ。公開面に出すかは氏名・所属・役職それぞれで運営が設定します。</p>
        <button class="btn" type="submit">追加する</button>
      </form></details>
  </section>`;

  /* 学び */
  body += `<section class="sec"><div class="shead"><h3>Learnings <em>澤さんからの学び</em></h3><span class="cnt">${learnings.length}</span></div>
    ${learnings.length
      ? `<div class="stack">${learnings.map((l) => U.learnCard(l)).join("")}</div>`
      : `<p class="empty">まだ登録されていません。発言を引用の形で切り出せます。</p>`}
    <details class="disc"><summary>学びを追加</summary>
      <form class="form" method="post" action="/app/activities/${id}/learning" data-draft="learning-${id}">
        <div class="field"><label>Quote <span class="jp">引用</span><span class="req">必須</span></label>
          <textarea name="quote" rows="4" required placeholder="言われたことをそのまま書く"></textarea></div>
        <div class="field"><label>Context <span class="jp">文脈</span><span class="opt">任意・1行</span></label>
          <input type="text" name="context" autocomplete="off" placeholder="どういう場面で出た言葉か"></div>
        <div class="field"><label>Speaker <span class="jp">誰の言葉か</span></label>
          <select name="speaker_kind"><option value="sawa">澤さん</option><option value="guest">ゲスト</option><option value="member">ゼミ生</option></select></div>
        <p class="whisper">引用カードとして保存されます。公開の判断は運営が行います。</p>
        <div class="formfoot"><span class="saved" data-saved>下書き保存</span><button class="btn" type="submit">保存する</button></div>
      </form></details>
  </section>`;

  /* 振り返り */
  body += `<section class="sec"><div class="shead"><h3>Reflections <em>振り返り</em></h3><span class="cnt">${refl.length}/${members}人</span></div>`;
  if (!mine) {
    body += `<form class="form" method="post" action="/app/activities/${id}/reflection" data-draft="refl-${id}" style="margin-bottom:16px">
      <div class="field"><label>Your reflection <span class="jp">あなたの振り返り</span><span class="req">必須</span></label>
        <textarea name="body" rows="7" required placeholder="印象に残ったこと&#10;自分はどう動いたか&#10;次に試すこと"></textarea></div>
      <p class="whisper">この内容は公開面に出ません。公開に切り替えることもできません。</p>
      <div class="formfoot"><span class="saved" data-saved>下書き保存</span><button class="btn" type="submit">保存する</button></div>
    </form>`;
  }
  body += refl.map((r: any) => `<div class="refl${r.user_id === user.id ? " mine" : ""}">
      <div class="rh">${U.avatar(r.name, r.user_id === user.id)}<span class="who">${esc(r.name)}</span>
        <span class="tnum">${U.mdDate(r.updated_at.slice(0, 10))}</span>
        ${r.user_id === user.id ? `<span class="fill"></span>` : ""}</div>
      <p class="rb">${esc(r.body)}</p></div>`).join("");
  if (mine) {
    body += `<details class="disc"><summary>自分の振り返りを編集</summary>
      <form class="form" method="post" action="/app/activities/${id}/reflection">
        <div class="field"><label>Your reflection <span class="jp">あなたの振り返り</span></label>
          <textarea name="body" rows="7" required>${esc(mine.body)}</textarea></div>
        <button class="btn" type="submit">更新する</button></form></details>`;
  }
  if (!refl.length) body += `<p class="empty">まだ誰も書いていません。最初の1人になれます。</p>`;
  body += `</section>`;

  if (isEditor) {
    body += `<section class="sec"><a class="btn ghost" href="/app/activities/${id}/publish">
      ${a.visibility === "public" ? "公開を取り消す" : "公開に切り替える"}（運営）</a></section>`;
  }

  return page(env, user, a.title, "feed", body, { href: "/app", label: "タイムラインに戻る" });
}

/* ══ 公開切替プレビュー ═════════════════════════════ */
export async function renderPublish(env: Env, user: U.User, id: string) {
  const a = await env.DB.prepare("SELECT * FROM activities WHERE id=?").bind(id).first<any>();
  if (!a) return null;
  const toPub = a.visibility !== "public";
  const ph = (await env.DB.prepare("SELECT consent_checked FROM photos WHERE activity_id=?").bind(id).all<any>()).results ?? [];
  const lr = (await env.DB.prepare("SELECT visibility FROM learnings WHERE activity_id=?").bind(id).all<any>()).results ?? [];
  const vi = await env.DB.prepare("SELECT COUNT(*) n FROM visits WHERE activity_id=?").bind(id).first<{ n: number }>();
  const rf = await env.DB.prepare("SELECT COUNT(*) n FROM reflections WHERE activity_id=?").bind(id).first<{ n: number }>();

  const ok = ph.filter((p: any) => p.consent_checked).length;
  const no = ph.length - ok;
  const lpub = lr.filter((l: any) => l.visibility === "public").length;

  const yes: [string, string][] = [["活動タイトルと3行要約", ""], [`写真リンク ${ok}件`, "写り込み確認済のものだけ"]];
  if (lr.length) yes.push([`学び ${lpub}件`, "公開フラグを立てたものだけ"]);
  if (vi?.n) yes.push([`来訪者 ${vi.n}名`, "公開可に設定した項目だけ"]);
  const nope: [string, string][] = [[`振り返り ${rf?.n ?? 0}件`, "仕様として公開できません"]];
  if (no) nope.push([`写真リンク ${no}件`, "写り込み未確認"]);
  if (lr.length - lpub) nope.push([`学び ${lr.length - lpub}件`, "公開フラグが立っていません"]);

  const row = (r: [string, string], kind: "yes" | "no") =>
    `<div class="pubrow ${kind}"><span class="ic">${kind === "yes" ? "出る" : "出ない"}</span>
      <span class="t">${esc(r[0])}${r[1] ? `<span class="s">${esc(r[1])}</span>` : ""}</span></div>`;

  const body = `
  <div class="pagehead"><p class="eyebrow">Visibility</p><h1>${toPub ? "公開に切り替える" : "公開を取り消す"}</h1>
    <p class="lede"><span class="tnum">${U.mdDate(a.date)}</span> ${esc(a.title)}</p></div>
  ${toPub
    ? `<section class="sec"><div class="shead"><h3>公開面に出るもの</h3></div>${yes.map((r) => row(r, "yes")).join("")}</section>
       <section class="sec"><div class="shead"><h3>出ないもの</h3></div>${nope.map((r) => row(r, "no")).join("")}</section>`
    : `<p class="empty">公開面からこの活動を取り下げます。内部では引き続き読めます。</p>`}
  <form method="post" action="/app/activities/${id}/publish" class="stack" style="margin-top:20px">
    <button class="btn" type="submit">${toPub ? "この内容で公開する" : "公開を取り消す"}</button>
    <a class="btn ghost" href="/app/activities/${id}">やめる</a></form>`;
  return page(env, user, "公開の切り替え", "feed", body, { href: `/app/activities/${id}`, label: "活動に戻る" });
}

/* ══ 自分 ═══════════════════════════════════════════ */
export async function renderMe(env: Env, user: U.User, msg: string | null, members: number) {
  const mine = (await env.DB.prepare(
    `SELECT r.body, r.updated_at, a.id, a.title, a.date FROM reflections r JOIN activities a ON a.id=r.activity_id
     WHERE r.user_id=? ORDER BY a.date DESC`
  ).bind(user.id).all<any>()).results ?? [];
  const todo = (await env.DB.prepare(
    `SELECT a.id,a.title,a.date FROM activities a
     WHERE NOT EXISTS (SELECT 1 FROM reflections r WHERE r.activity_id=a.id AND r.user_id=?)
     ORDER BY a.date DESC`
  ).bind(user.id).all<any>()).results ?? [];

  let body = U.flash(msg);
  body += `<div class="pagehead"><p class="eyebrow">${esc(user.role)}</p><h1>${esc(user.name)}</h1>
    <p class="lede">${esc(user.email)}</p></div>`;

  if (todo.length)
    body += `<div class="todo" style="margin-bottom:20px"><div class="h"><span class="dot"></span>未記入の振り返りが ${todo.length}件</div>
      <div class="row">${todo.map((a: any) => `<a href="/app/activities/${a.id}"><span class="tnum">${U.mdDate(a.date)}</span>${esc(a.title)}</a>`).join("")}</div></div>`;

  body += `<section class="sec"><div class="shead"><h3>My reflections <em>書いた振り返り</em></h3><span class="cnt">${mine.length}</span></div>
    ${mine.length
      ? mine.map((r: any) => `<div class="refl"><div class="rh"><span class="tnum">${U.mdDate(r.date)}</span>
          <a class="who" href="/app/activities/${r.id}" style="text-decoration:none">${esc(r.title)}</a></div>
          <p class="rb" style="padding-left:0">${esc(r.body)}</p></div>`).join("")
      : `<p class="empty">まだ書いていません。</p>`}</section>`;

  body += `<section class="sec" style="display:flex;flex-direction:column;gap:10px">
    <a class="btn ghost" href="/app/guide">書きかたと公開のルール</a>
    <form method="post" action="/logout"><button class="btn ghost" type="submit">ログアウト</button></form></section>`;

  return page(env, user, "自分", "me", body);
}

/* ══ 運営 ═══════════════════════════════════════════ */
export async function renderAdmin(
  env: Env,
  user: U.User,
  msg: string | null,
  issued?: { name: string; url: string; fresh: boolean }
) {
  const users = (await env.DB.prepare("SELECT name,email,role,last_login_at FROM users ORDER BY created_at").all<any>()).results ?? [];
  const sched = (await env.DB.prepare("SELECT date,label FROM schedule ORDER BY date DESC LIMIT 24").all<any>()).results ?? [];
  const admins = users.filter((u: any) => u.role === "admin").length;
  const pending = await env.DB.prepare("SELECT COUNT(*) n FROM photos WHERE consent_checked=0").first<{ n: number }>();

  let body = U.flash(msg);
  body += `<div class="pagehead"><p class="eyebrow">Admin</p><h1>運営</h1>
    <p class="lede">メンバー、ゼミ開催日、公開待ちの確認。</p></div>`;

  if (issued)
    body += `<div class="issued">
      <div class="k">${issued.fresh ? "招待しました" : "ログインリンクを再発行しました"} — ${esc(issued.name)}</div>
      <p>このリンクを本人に渡してください。<b>1回使うと無効</b>になり、7日で切れます。</p>
      <div class="linkbox"><code data-copy-src>${esc(issued.url)}</code>
        <button type="button" class="btn sm" data-copy>コピー</button></div>
      <p class="warn">リンクを持っている人はそのアカウントとしてログインできます。本人にだけ、1対1で渡してください。</p>
    </div>`;

  if (admins < 2)
    body += `<div class="flash err"><span>管理者が ${admins}人です。代替わりで引き継げなくなるため、2人以上にしてください（SPEC 10章）。</span></div>`;
  if (pending?.n)
    body += `<div class="flash ok"><span>写り込み未確認の写真が ${pending.n}枚あります。活動ログから確認できます。</span></div>`;

  body += `<section class="sec"><div class="shead"><h3>Members <em>メンバー</em></h3><span class="cnt">${users.length}</span></div>
    <div class="stack tight">${users.map((u: any) => `<div class="mcard">
      <div class="top">${U.avatar(u.name)}
        <div class="who"><div class="n">${esc(u.name)}</div><div class="e">${esc(u.email)}</div></div>
        ${U.badge(u.role, u.role === "member" ? "int" : "pub")}</div>
      <div class="bot"><span class="tnum">${u.last_login_at ? "最終ログイン " + esc(u.last_login_at.slice(0, 10)) : "未ログイン"}</span>
        ${user.role === "admin"
          ? `<form class="rename" method="post" action="/app/admin/rename">
               <input type="hidden" name="email" value="${esc(u.email)}">
               <input type="text" name="name" value="${esc(u.name)}" aria-label="${esc(u.name)} の表示名">
               <button type="submit">名前を変える</button></form>
             <form method="post" action="/app/admin/relink">
               <input type="hidden" name="email" value="${esc(u.email)}">
               <button class="linkbtn" type="submit">リンク発行</button></form>`
          : ""}</div>
    </div>`).join("")}</div></section>`;

  if (user.role === "admin")
    body += `<section class="sec"><details class="disc" open><summary>メンバーを招待する</summary>
      <form class="form" method="post" action="/app/admin/invite">
        <div class="field"><label>Email <span class="jp">メールアドレス</span><span class="req">必須</span></label>
          <input type="email" name="email" required placeholder="you@example.com">
          <p class="hint">卒業後も使えるよう、大学メールに限定していません（SPEC 8章）。メール送信を設定するまでは、発行されたリンクをLINEなどで本人に渡してください。</p></div>
        <div class="field"><label>Name <span class="jp">名前</span><span class="opt">任意</span></label><input type="text" name="name"></div>
        <div class="field"><label>Role <span class="jp">権限</span></label>
          <select name="role"><option value="member">member — 投稿と閲覧</option>
            <option value="editor">editor — 公開判断と写真確認</option>
            <option value="admin">admin — 招待と引き継ぎ</option></select></div>
        <button class="btn" type="submit">招待する</button>
      </form></details></section>`;

  body += `<section class="sec"><div class="shead"><h3>Schedule <em>ゼミ開催日</em></h3><span class="cnt">${sched.length}</span></div>
    <p class="whisper" style="margin-bottom:12px">登録した日はカレンダーに出ます。その日の活動ログがないと「記録の抜け」として赤く出ます。</p>
    ${sched.length
      ? `<div class="tablewrap"><table><tbody>${sched.map((s: any) => `<tr>
          <td class="tnum">${esc(s.date)}</td><td style="color:var(--ink-3)">${esc(s.label || "")}</td>
          <td style="text-align:right"><form method="post" action="/app/admin/schedule/delete">
            <input type="hidden" name="date" value="${esc(s.date)}">
            <button class="linkbtn" type="submit" style="color:var(--flag)">取り消す</button></form></td></tr>`).join("")}</tbody></table></div>`
      : `<p class="empty">まだ登録されていません。</p>`}
    <details class="disc"><summary>開催日を登録する</summary>
      <form class="form" method="post" action="/app/admin/schedule">
        <div class="field"><label>Date <span class="jp">日付</span><span class="req">必須</span></label><input type="date" name="date" required></div>
        <div class="field"><label>Label <span class="jp">ラベル</span><span class="opt">任意</span></label><input type="text" name="label" placeholder="第9回"></div>
        <button class="btn" type="submit">登録する</button></form></details></section>`;

  return page(env, user, "運営", "admin", body);
}

/* ══ ガイド ═════════════════════════════════════════ */
export function renderGuide(env: Env, user: U.User) {
  const body = `
  <div class="pagehead"><p class="eyebrow">Guide</p><h1>書きかたと公開のルール</h1>
    <p class="lede">代が変わっても同じ使われかたをするように、口伝にせずここに置いています（SPEC 10章）。</p></div>

  <section class="sec"><div class="shead"><h3>何を書くか</h3></div>
    <p style="font-size:14px;line-height:1.9;color:var(--ink-2)">活動ログの3行要約は「何をした / 何が起きた / 何が残った」。
    うまく書こうとしなくていいので、起きたことをそのまま置いてください。<br>
    振り返りは自分の視点だけで構いません。同じ回について複数人の見かたが並ぶことに意味があります。</p></section>

  <section class="sec"><div class="shead"><h3>公開の判断</h3></div>
    <p style="font-size:14px;line-height:1.9;color:var(--ink-2)">既定はすべて内部のみ。公開に切り替えるのは運営だけです。<br>
    <b>振り返りは公開できません。</b>切り替える手段自体がありません。<br>
    写真は写り込みを確認してから。確認するまで公開対象に数えません。<br>
    来訪者の氏名・所属・役職は、公開可にした項目だけが外に出ます。</p></section>

  <section class="sec"><div class="shead"><h3>引き継ぎ</h3></div>
    <p style="font-size:14px;line-height:1.9;color:var(--ink-2)">管理者は常に2人以上。1人になると運営画面に警告が出ます。<br>
    代が変わるときは、新しいメンバーを招待し、運営を2〜3名任命し、前の運営をmemberに戻します。閲覧はそのまま残ります。</p></section>`;
  return page(env, user, "ガイド", "me", body, { href: "/app/me", label: "自分に戻る" });
}
