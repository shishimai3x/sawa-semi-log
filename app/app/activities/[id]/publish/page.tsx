import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Shell } from "@/components/Shell";
import { Empty, SectionHead, mdDate } from "@/components/ui";
import { canEdit, currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { togglePublish } from "@/lib/actions";

export const metadata = { title: "公開の切り替え" };

function Row({ kind, title, note }: { kind: "yes" | "no"; title: string; note?: string }) {
  return (
    <div className={`pubrow ${kind}`}>
      <span className="ic">{kind === "yes" ? "出る" : "出ない"}</span>
      <span className="t">
        {title}
        {note ? <span className="s">{note}</span> : null}
      </span>
    </div>
  );
}

export default async function PublishPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (!canEdit(user)) redirect("/app");
  const { id } = await params;

  const acts = (await sql`
    SELECT id, date::text AS date, title, visibility FROM activities WHERE id = ${id}`) as {
    id: string;
    date: string;
    title: string;
    visibility: string;
  }[];
  if (!acts.length) notFound();
  const a = acts[0];
  const toPublic = a.visibility !== "public";

  const [counts] = (await sql`
    SELECT
      (SELECT COUNT(*) FROM photos WHERE activity_id = ${id} AND consent_checked)::int AS ok_photos,
      (SELECT COUNT(*) FROM photos WHERE activity_id = ${id} AND NOT consent_checked)::int AS no_photos,
      (SELECT COUNT(*) FROM learnings WHERE activity_id = ${id} AND visibility = 'public')::int AS pub_learnings,
      (SELECT COUNT(*) FROM learnings WHERE activity_id = ${id} AND visibility <> 'public')::int AS int_learnings,
      (SELECT COUNT(*) FROM visits WHERE activity_id = ${id})::int AS visits,
      (SELECT COUNT(*) FROM reflections WHERE activity_id = ${id})::int AS reflections
  `) as {
    ok_photos: number;
    no_photos: number;
    pub_learnings: number;
    int_learnings: number;
    visits: number;
    reflections: number;
  }[];

  return (
    <Shell user={user} current="feed" back={{ href: `/app/activities/${id}`, label: "活動に戻る" }}>
      <div className="pagehead">
        <p className="eyebrow">Visibility</p>
        <h1>{toPublic ? "公開に切り替える" : "公開を取り消す"}</h1>
        <p className="lede">
          <span className="tnum">{mdDate(a.date)}</span> {a.title}
        </p>
      </div>

      {toPublic ? (
        <>
          <section className="sec">
            <SectionHead en="公開面に出るもの" />
            <Row kind="yes" title="活動タイトルと3行要約" />
            <Row kind="yes" title={`写真リンク ${counts.ok_photos}件`} note="写り込み確認済のものだけ" />
            {counts.pub_learnings + counts.int_learnings > 0 ? (
              <Row kind="yes" title={`学び ${counts.pub_learnings}件`} note="公開フラグを立てたものだけ" />
            ) : null}
            {counts.visits ? (
              <Row kind="yes" title={`来訪者 ${counts.visits}名`} note="公開可に設定した項目だけ" />
            ) : null}
          </section>
          <section className="sec">
            <SectionHead en="出ないもの" />
            <Row kind="no" title={`振り返り ${counts.reflections}件`} note="仕様として公開できません" />
            {counts.no_photos ? <Row kind="no" title={`写真リンク ${counts.no_photos}件`} note="写り込み未確認" /> : null}
            {counts.int_learnings ? (
              <Row kind="no" title={`学び ${counts.int_learnings}件`} note="公開フラグが立っていません" />
            ) : null}
          </section>
        </>
      ) : (
        <Empty>公開面からこの活動を取り下げます。内部では引き続き読めます。</Empty>
      )}

      <form action={togglePublish.bind(null, id)} className="stack" style={{ marginTop: 20 }}>
        <button className="btn" type="submit">
          {toPublic ? "この内容で公開する" : "公開を取り消す"}
        </button>
      </form>
      <div style={{ marginTop: 10 }}>
        <Link className="btn ghost" href={`/app/activities/${id}`}>
          やめる
        </Link>
      </div>
    </Shell>
  );
}
