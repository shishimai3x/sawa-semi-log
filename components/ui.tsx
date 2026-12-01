import Link from "next/link";
import type { ReactNode } from "react";
import type { ActivityRow, Learning } from "@/lib/db";

/* ── 小さな部品 ─────────────────────────────────────── */

export const mdDate = (d: string) => {
  const p = d.split("-");
  return `${Number(p[1])}/${Number(p[2])}`;
};
export const dayOf = (d: string) => ({
  y: Number(d.slice(0, 4)),
  m: Number(d.slice(5, 7)),
  d: Number(d.slice(8, 10)),
});

export function Avatar({ name, me, kind }: { name: string; me?: boolean; kind?: "guest" }) {
  return (
    <span className={`av${me ? " me-av" : ""}${kind === "guest" ? " g" : ""}`}>
      {(name || "?").trim().slice(0, 1)}
    </span>
  );
}

export function Badge({ children, kind = "int" }: { children: ReactNode; kind?: "pub" | "int" | "flag" | "brass" }) {
  return <span className={`badge ${kind}`}>{children}</span>;
}

/** 振り返りの充足。書いた人数と「自分の抜け」を形で示す */
export function Meter({ written, total, youMissing }: { written: number; total: number; youMissing: boolean }) {
  return (
    <span className="meter" role="img" aria-label={`振り返り ${written}/${total}人`}>
      {Array.from({ length: total }, (_, i) => (
        <i key={i} className={i < written ? "on" : youMissing && i === written ? "me" : ""} />
      ))}
    </span>
  );
}

export function Flash({ message, kind = "ok" }: { message?: string; kind?: "ok" | "err" }) {
  if (!message) return null;
  return <div className={`flash ${kind}`}>{message}</div>;
}

export function SectionHead({
  en,
  jp,
  count,
  right,
}: {
  en: string;
  jp?: string;
  count?: ReactNode;
  right?: ReactNode;
}) {
  return (
    <div className="shead">
      <h3>
        {en} {jp ? <em>{jp}</em> : null}
      </h3>
      {count !== undefined ? <span className="cnt">{count}</span> : null}
      {right ? <span className="fill">{right}</span> : null}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="empty">{children}</p>;
}

export function Whisper({ children }: { children: ReactNode }) {
  return <p className="whisper">{children}</p>;
}

/* ── アイコン ───────────────────────────────────────── */
const PATHS: Record<string, ReactNode> = {
  feed: <path d="M4 7h16M4 12h16M4 17h10" />,
  cal: (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
      <path d="M8 3v4M16 3v4M3.5 10h17" />
    </>
  ),
  me: (
    <>
      <circle cx="12" cy="8.5" r="3.6" />
      <path d="M4.8 20c.8-3.6 3.7-5.6 7.2-5.6s6.4 2 7.2 5.6" />
    </>
  ),
  admin: (
    <>
      <path d="M12 3.2 19 6v5.6c0 4.2-2.8 7.5-7 9.2-4.2-1.7-7-5-7-9.2V6z" />
      <path d="M9.3 12.2l1.9 1.9 3.6-3.8" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  back: <path d="M14.5 5.5 8 12l6.5 6.5" />,
};

export function Icon({ name, size = 20 }: { name: string; size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {PATHS[name]}
    </svg>
  );
}

/* ── 活動カード ─────────────────────────────────────── */
export function ActivityCard({ a, members }: { a: ActivityRow; members: number }) {
  const youMissing = !a.mine;
  return (
    <Link className="card" href={`/app/activities/${a.id}`}>
      <div className="chead">
        <span className="ctitle">{a.title}</span>
        <Badge kind={a.visibility === "public" ? "pub" : "int"}>{a.visibility === "public" ? "公開" : "内部"}</Badge>
      </div>
      {a.guests ? (
        <div className="guest">
          <Badge kind="brass">guest</Badge>
          {a.guests}
        </div>
      ) : null}
      <p className="sum">{a.summary}</p>
      {a.first_quote ? (
        <div className="peek">
          <span className="q">「</span>
          <p>{a.first_quote}</p>
        </div>
      ) : null}
      <div className="cfoot">
        {a.photo_count ? (
          <span className="mini">
            写真 <span className="tnum">{a.photo_count}</span>
          </span>
        ) : null}
        <span className="mini">
          <Meter written={a.reflection_count} total={members} youMissing={youMissing} />
          <span className="tnum">
            {a.reflection_count}/{members}
          </span>
        </span>
        {a.learning_count ? (
          <span className="mini">
            学び <span className="tnum">{a.learning_count}</span>
          </span>
        ) : null}
        {youMissing ? <span className="youtag">あなた未記入</span> : null}
      </div>
    </Link>
  );
}

/* ── 学びカード ─────────────────────────────────────── */
const SPEAKER: Record<string, string> = { sawa: "澤さん", guest: "ゲスト", member: "ゼミ生" };

export function LearnCard({ l, link }: { l: Learning; link?: boolean }) {
  const who = l.speaker_name || SPEAKER[l.speaker_kind] || "—";
  return (
    <div className="learn">
      <div className="k">澤さんからの学び</div>
      <p className="quote">{l.quote}</p>
      {l.context ? <p className="ctx">{l.context}</p> : null}
      <div className="lfoot">
        <span className="sp">{who}</span>
        <Badge kind={l.visibility === "public" ? "pub" : "int"}>
          {l.visibility === "public" ? "公開" : "内部のみ"}
        </Badge>
        {link && l.activity_id ? (
          <Link className="fill linkbtn" href={`/app/activities/${l.activity_id}`}>
            元の活動へ →
          </Link>
        ) : null}
      </div>
    </div>
  );
}

/* ── タイムラインの日付レール ───────────────────────── */
export function RailRow({ date, kind, children }: { date: string; kind: "a" | "l"; children: ReactNode }) {
  const p = dayOf(date);
  return (
    <div className="frow">
      <div className={`rail${kind === "l" ? " l" : ""}`}>
        <div className="md">
          <b>{p.d}</b>
          {p.m}月
        </div>
        <span className="mark" />
      </div>
      <div className="fcell">{children}</div>
    </div>
  );
}
