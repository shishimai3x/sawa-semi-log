import Link from "next/link";
import { redirect } from "next/navigation";
import { Shell } from "@/components/Shell";
import { ActivityCard, Badge, Empty, Flash, Icon, LearnCard, dayOf } from "@/components/ui";
import { currentUser, memberCount } from "@/lib/auth";
import { sql, todayISO, type Learning, type ActivityRow } from "@/lib/db";

export const metadata = { title: "カレンダー" };

const WEEK = ["日", "月", "火", "水", "木", "金", "土"];
const pad = (n: number) => String(n).padStart(2, "0");

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ y?: string; mo?: string; d?: string; m?: string }>;
}) {
  const user = await currentUser();
  if (!user) redirect("/login");
  const sp = await searchParams;
  const today = todayISO();
  const y = Number(sp.y) || Number(today.slice(0, 4));
  const mo = Number(sp.mo) || Number(today.slice(5, 7));
  const sel = sp.d ?? null;
  const members = memberCount();

  const first = `${y}-${pad(mo)}-01`;
  const days = new Date(y, mo, 0).getDate();
  const last = `${y}-${pad(mo)}-${pad(days)}`;

  const actDays = (await sql`
    SELECT DISTINCT date::text AS date FROM activities WHERE date BETWEEN ${first} AND ${last}`) as { date: string }[];
  const lrnDays = (await sql`
    SELECT DISTINCT created_at::date::text AS date FROM learnings
    WHERE activity_id IS NULL AND created_at::date BETWEEN ${first} AND ${last}`) as { date: string }[];
  const planDays = (await sql`
    SELECT date::text AS date FROM schedule WHERE date BETWEEN ${first} AND ${last}`) as { date: string }[];
  const unwritten = (await sql`
    SELECT DISTINCT a.date::text AS date FROM activities a
    WHERE a.date BETWEEN ${first} AND ${last}
      AND NOT EXISTS (SELECT 1 FROM reflections r WHERE r.activity_id = a.id AND r.user_id = ${user.id})`) as {
    date: string;
  }[];

  const hasAct = new Set(actDays.map((r) => r.date));
  const hasLrn = new Set(lrnDays.map((r) => r.date));
  const planned = new Set(planDays.map((r) => r.date));
  const unwrit = new Set(unwritten.map((r) => r.date));

  const prev = mo === 1 ? { y: y - 1, mo: 12 } : { y, mo: mo - 1 };
  const next = mo === 12 ? { y: y + 1, mo: 1 } : { y, mo: mo + 1 };
  const href = (yy: number, mm: number, d?: string) => `/app/calendar?y=${yy}&mo=${mm}${d ? `&d=${d}` : ""}`;

  let gaps = 0;
  let firstGap: string | null = null;
  const cells: React.ReactNode[] = [];
  for (let i = 0; i < new Date(y, mo - 1, 1).getDay(); i++) cells.push(<span key={`o${i}`} className="day out" />);
  for (let d = 1; d <= days; d++) {
    const ds = `${y}-${pad(mo)}-${pad(d)}`;
    const a = hasAct.has(ds);
    const l = hasLrn.has(ds);
    const p = planned.has(ds);
    const miss = p && !a;
    const past = ds <= today;
    if (miss && past) {
      gaps++;
      if (!firstGap) firstGap = ds;
    }
    const cls = ["day"];
    if (ds === today) cls.push("today");
    if (miss && past) cls.push("miss");
    if (ds === sel) cls.push("sel");
    if (!a && !l && !p) cls.push("plain");
    cells.push(
      <Link key={ds} className={cls.join(" ")} href={href(y, mo, ds)}>
        {d}
        <span className="dots">
          {a ? <i className="a" /> : null}
          {l ? <i className="l" /> : null}
          {unwrit.has(ds) || (miss && past) ? <i className="g" /> : miss ? <i className="p" /> : null}
        </span>
      </Link>
    );
  }

  let dayActs: ActivityRow[] = [];
  let dayLrn: Learning[] = [];
  if (sel) {
    dayActs = (await sql`
      SELECT a.id, a.date::text AS date, a.title, a.place, a.summary, a.visibility,
        (SELECT COUNT(*) FROM reflections r WHERE r.activity_id = a.id)::int AS reflection_count,
        (SELECT COUNT(*) FROM photos p WHERE p.activity_id = a.id)::int AS photo_count,
        (SELECT COUNT(*) FROM learnings l WHERE l.activity_id = a.id)::int AS learning_count,
        (SELECT COUNT(*) FROM reflections r WHERE r.activity_id = a.id AND r.user_id = ${user.id})::int AS mine,
        (SELECT string_agg(v.name, '、') FROM visits vi JOIN visitors v ON v.id = vi.visitor_id
          WHERE vi.activity_id = a.id) AS guests,
        (SELECT l.quote FROM learnings l WHERE l.activity_id = a.id ORDER BY l.created_at LIMIT 1) AS first_quote
      FROM activities a WHERE a.date = ${sel}`) as ActivityRow[];
    dayLrn = (await sql`
      SELECT id, quote, context, speaker_kind, speaker_name, visibility, activity_id FROM learnings
      WHERE activity_id IS NULL AND created_at::date = ${sel}`) as Learning[];
  }

  const selPlanned = sel ? planned.has(sel) : false;

  return (
    <Shell user={user} current="cal">
      <Flash message={sp.m} />

      <div className="row" style={{ marginBottom: 16, gap: 10, flexWrap: "wrap" }}>
        <div className="seg">
          <Link href="/app">タイムライン</Link>
          <Link href="/app/calendar" aria-current="page">
            カレンダー
          </Link>
        </div>
        <Link className="btn sm" href="/app/activities/new" style={{ marginLeft: "auto" }}>
          <Icon name="plus" size={15} /> 活動ログを追加
        </Link>
      </div>

      {gaps ? (
        <div className="todo" style={{ marginBottom: 16 }}>
          <div className="h">
            <span className="dot" />
            この月に記録の抜けが {gaps}日
          </div>
          <div className="row">
            <Link href={href(y, mo, firstGap!)}>抜けている日を見る</Link>
          </div>
        </div>
      ) : null}

      <div className="card">
        <div className="calbar">
          <div className="mo">
            {y}. {pad(mo)}
            <em>{mo}月</em>
          </div>
          <Link className="navb" href={href(prev.y, prev.mo)} aria-label="前の月">
            ←
          </Link>
          <Link className="navb" href={href(next.y, next.mo)} aria-label="次の月">
            →
          </Link>
        </div>
        <div className="wk" style={{ marginTop: 14 }}>
          {WEEK.map((w, i) => (
            <span key={w} className={i === 0 || i === 6 ? "s" : undefined}>
              {w}
            </span>
          ))}
        </div>
        <div className="grid">{cells}</div>
        <div className="legend" style={{ marginTop: 15, paddingTop: 14, borderTop: "1px solid var(--rule-2)" }}>
          <span>
            <i className="a" />
            活動ログあり
          </span>
          <span>
            <i className="l" />
            学びのみ
          </span>
          <span>
            <i className="g" />
            記録の抜け・未記入
          </span>
          <span>
            <i className="p" />
            この先のゼミ開催日
          </span>
        </div>
      </div>

      <div style={{ marginTop: 20 }}>
        {!sel ? (
          <Empty>日付を選ぶと、その日の記録が出ます。</Empty>
        ) : (
          <>
            <div className="spread" style={{ marginBottom: 12 }}>
              <b className="tnum" style={{ fontSize: 17, fontWeight: 700 }}>
                {dayOf(sel).m}/{dayOf(sel).d}
              </b>
              {selPlanned ? (
                <Badge kind={dayActs.length ? "pub" : "flag"}>{dayActs.length ? "記録あり" : "ゼミ開催日"}</Badge>
              ) : null}
            </div>

            {dayActs.length ? (
              <div className="stack">
                {dayActs.map((a) => (
                  <ActivityCard key={a.id} a={a} members={members} />
                ))}
              </div>
            ) : null}
            {dayLrn.length ? (
              <div className="stack" style={{ marginTop: 12 }}>
                {dayLrn.map((l) => (
                  <LearnCard key={l.id} l={l} />
                ))}
              </div>
            ) : null}

            {!dayActs.length && selPlanned && sel <= today ? (
              <div className="gap">
                <p>この日はゼミがありましたが、活動ログがまだありません。</p>
                <Link className="btn danger" href={`/app/activities/new?date=${sel}`}>
                  この日の活動ログを作る
                </Link>
              </div>
            ) : !dayActs.length && selPlanned ? (
              <Empty>この先のゼミ開催日です。終わったらここから活動ログを作れます。</Empty>
            ) : !dayActs.length && !dayLrn.length ? (
              <Empty>
                この日の記録はありません。{" "}
                <Link className="linkbtn" href={`/app/activities/new?date=${sel}`}>
                  この日の活動ログを作る
                </Link>
              </Empty>
            ) : null}
          </>
        )}
      </div>
    </Shell>
  );
}
