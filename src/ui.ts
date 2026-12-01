/* 画面の共通部品。レイアウト → プリミティブ → ドメイン部品 の順 */

export type User = { id: string; name: string; email: string; role: string };

export const esc = (s: unknown): string =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));

export const mdDate = (d: string): string => {
  const p = d.split("-");
  return `${Number(p[1])}/${Number(p[2])}`;
};
export const dayOf = (d: string) => ({ y: Number(d.slice(0, 4)), m: Number(d.slice(5, 7)), d: Number(d.slice(8, 10)) });
export const todayISO = (): string => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10); // JST

export const initial = (name: string): string => (name || "?").trim().slice(0, 1);

/* ── アイコン（1.6px ストローク・24グリッド） ───────── */
const ICON: Record<string, string> = {
  feed: '<path d="M4 7h16M4 12h16M4 17h10"/>',
  cal: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M8 3v4M16 3v4M3.5 10h17"/>',
  me: '<circle cx="12" cy="8.5" r="3.6"/><path d="M4.8 20c.8-3.6 3.7-5.6 7.2-5.6s6.4 2 7.2 5.6"/>',
  admin: '<path d="M12 3.2 19 6v5.6c0 4.2-2.8 7.5-7 9.2-4.2-1.7-7-5-7-9.2V6z"/><path d="M9.3 12.2l1.9 1.9 3.6-3.8"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  back: '<path d="M14.5 5.5 8 12l6.5 6.5"/>',
};
export const icon = (n: string, size = 20): string =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n] ?? ""}</svg>`;

/* ── プリミティブ ───────────────────────────────────── */
export const avatar = (name: string, isMe = false, cls = ""): string =>
  `<span class="av ${isMe ? "me-av" : ""} ${cls}">${esc(initial(name))}</span>`;

export const badge = (text: string, kind: "pub" | "int" | "flag" | "brass" = "int"): string =>
  `<span class="badge ${kind}">${esc(text)}</span>`;

export const meter = (written: number, total: number, youMissing: boolean): string => {
  let h = `<span class="meter" role="img" aria-label="振り返り ${written}/${total}人">`;
  for (let i = 0; i < total; i++) {
    const cls = i < written ? "on" : youMissing && i === written ? "me" : "";
    h += `<i class="${cls}"></i>`;
  }
  return h + "</span>";
};

export const flash = (msg: string | null, kind: "ok" | "err" = "ok"): string =>
  msg ? `<div class="flash ${kind}">${esc(msg)}</div>` : "";

/* ── レイアウト ─────────────────────────────────────── */
const HEAD = (title: string, appName: string) => `<!doctype html>
<html lang="ja"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow">
<title>${esc(title)} — ${esc(appName)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Zen+Kaku+Gothic+New:wght@400;500;700;900&family=Zen+Old+Mincho:wght@400;600&family=Inter:wght@400;500;600;700&display=swap">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/app.css">
</head><body>`;

const NAV = [
  { href: "/app", key: "feed", label: "タイムライン" },
  { href: "/app/calendar", key: "cal", label: "カレンダー" },
  { href: "/app/me", key: "me", label: "自分" },
];

export function layout(opts: {
  title: string;
  appName: string;
  user: User;
  current: string;
  body: string;
  back?: { href: string; label: string };
}): string {
  const items = [...NAV];
  if (opts.user.role === "editor" || opts.user.role === "admin")
    items.push({ href: "/app/admin", key: "admin", label: "運営" });

  const navLinks = items
    .map(
      (n) =>
        `<a class="navitem" href="${n.href}"${opts.current === n.key ? ' aria-current="page"' : ""}>` +
        `<span class="i">${icon(n.key, 18)}</span>${esc(n.label)}</a>`
    )
    .join("");

  const tabLinks = items
    .map(
      (n) =>
        `<a class="tab" href="${n.href}"${opts.current === n.key ? ' aria-current="page"' : ""}>` +
        `<span class="i">${icon(n.key, 20)}</span>${esc(n.label)}</a>`
    )
    .join("");

  const brand = `<a class="brand" href="/app"><span class="glyph">澤</span><span>${esc(opts.appName)}</span></a>`;
  const meBlock =
    `<a class="me" href="/app/me">${avatar(opts.user.name, true)}` +
    `<span class="t"><span class="n">${esc(opts.user.name)}</span>` +
    `<span class="r">${esc(opts.user.role)}</span></span></a>`;

  return (
    HEAD(opts.title, opts.appName) +
    `<div class="app">
<aside class="side">${brand}<nav>${navLinks}</nav><div class="foot">${meBlock}</div></aside>
<div>
  <header class="topbar">${
    opts.back
      ? `<a class="iconbtn" href="${opts.back.href}" aria-label="${esc(opts.back.label)}">${icon("back", 19)}</a>`
      : ""
  }${brand}</header>
  <main class="main">${opts.body}</main>
</div>
</div>
<nav class="tabs">${tabLinks}</nav>
<script src="/app.js" defer></script>
</body></html>`
  );
}

export function authLayout(appName: string, body: string): string {
  return (
    HEAD("ログイン", appName) +
    `<div class="auth"><div class="authbox">
<div class="brand"><span class="glyph">澤</span><span>${esc(appName)}</span></div>
${body}
</div></div></body></html>`
  );
}

/* ── ドメイン部品 ───────────────────────────────────── */
export type ActivityRow = {
  id: string; date: string; title: string; place: string | null; summary: string;
  visibility: string; reflection_count: number; photo_count: number; learning_count: number;
  mine: number; guests: string | null; first_quote: string | null;
};

export function activityCard(a: ActivityRow, members: number): string {
  const youMissing = !a.mine;
  return `<a class="card" href="/app/activities/${a.id}">
  <div class="chead"><span class="ctitle">${esc(a.title)}</span>${badge(
    a.visibility === "public" ? "公開" : "内部",
    a.visibility === "public" ? "pub" : "int"
  )}</div>
  ${a.guests ? `<div class="guest">${badge("guest", "brass")}${esc(a.guests)}</div>` : ""}
  <p class="sum">${esc(a.summary)}</p>
  ${a.first_quote ? `<div class="peek"><span class="q">「</span><p>${esc(a.first_quote)}</p></div>` : ""}
  <div class="cfoot">
    ${a.photo_count ? `<span class="mini">写真 <span class="tnum">${a.photo_count}</span></span>` : ""}
    <span class="mini">${meter(a.reflection_count, members, youMissing)}<span class="tnum">${a.reflection_count}/${members}</span></span>
    ${a.learning_count ? `<span class="mini">学び <span class="tnum">${a.learning_count}</span></span>` : ""}
    ${youMissing ? `<span class="youtag">あなた未記入</span>` : ""}
  </div></a>`;
}

export type LearningRow = {
  id: string; quote: string; context: string | null; speaker_kind: string;
  speaker_name: string | null; visibility: string; activity_id: string | null;
};

const SPEAKER: Record<string, string> = { sawa: "澤さん", guest: "ゲスト", member: "ゼミ生" };

export function learnCard(l: LearningRow, link = false): string {
  const who = l.speaker_name || SPEAKER[l.speaker_kind] || "—";
  return `<div class="learn">
  <div class="k">澤さんからの学び</div>
  <p class="quote">${esc(l.quote)}</p>
  ${l.context ? `<p class="ctx">${esc(l.context)}</p>` : ""}
  <div class="lfoot"><span class="sp">${esc(who)}</span>${badge(
    l.visibility === "public" ? "公開" : "内部のみ",
    l.visibility === "public" ? "pub" : "int"
  )}${link && l.activity_id ? `<a class="fill linkbtn" href="/app/activities/${l.activity_id}">元の活動へ →</a>` : ""}</div>
</div>`;
}

export function railRow(date: string, kind: "a" | "l", cell: string): string {
  const p = dayOf(date);
  return `<div class="frow"><div class="rail ${kind === "l" ? "l" : ""}">
  <div class="md"><b>${p.d}</b>${p.m}月</div><span class="mark"></span></div>
  <div class="fcell">${cell}</div></div>`;
}
