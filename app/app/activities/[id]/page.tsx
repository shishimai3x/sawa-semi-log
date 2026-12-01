import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Shell } from "@/components/Shell";
import { DraftForm } from "@/components/DraftForm";
import { Avatar, Badge, Empty, Flash, LearnCard, SectionHead, Whisper, mdDate } from "@/components/ui";
import { canEdit, currentUser, memberCount } from "@/lib/auth";
import { sql, type Learning, type PhotoLink } from "@/lib/db";
import {
  addLearning,
  addPhotoLink,
  addVisitor,
  deletePhotoLink,
  saveReflection,
  togglePhotoConsent,
} from "@/lib/actions";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ m?: string }> };

export async function generateMetadata({ params }: Props) {
  const { id } = await params;
  const rows = (await sql`SELECT title FROM activities WHERE id = ${id}`) as { title: string }[];
  return { title: rows[0]?.title ?? "活動ログ" };
}

export default async function ActivityPage({ params, searchParams }: Props) {
  const user = await currentUser();
  if (!user) redirect("/login");
  const { id } = await params;
  const { m } = await searchParams;
  const members = memberCount();
  const editor = canEdit(user);

  const acts = (await sql`
    SELECT id, date::text AS date, title, place, summary, visibility FROM activities WHERE id = ${id}`) as {
    id: string;
    date: string;
    title: string;
    place: string | null;
    summary: string;
    visibility: string;
  }[];
  if (!acts.length) notFound();
  const a = acts[0];

  const photos = (await sql`
    SELECT id, url, label, consent_checked FROM photos WHERE activity_id = ${id} ORDER BY created_at`) as PhotoLink[];
  const visitors = (await sql`
    SELECT v.id, v.name, v.org, v.title,
      (SELECT COUNT(*) FROM visits x WHERE x.visitor_id = v.id)::int AS times
    FROM visits vi JOIN visitors v ON v.id = vi.visitor_id
    WHERE vi.activity_id = ${id} ORDER BY v.name`) as {
    id: string;
    name: string;
    org: string | null;
    title: string | null;
    times: number;
  }[];
  const learnings = (await sql`
    SELECT id, quote, context, speaker_kind, speaker_name, visibility, activity_id
    FROM learnings WHERE activity_id = ${id} ORDER BY created_at`) as Learning[];
  const reflections = (await sql`
    SELECT r.id, r.user_id, r.body, r.updated_at::date::text AS day, u.name
    FROM reflections r JOIN users u ON u.id = r.user_id
    WHERE r.activity_id = ${id} ORDER BY r.created_at DESC`) as {
    id: string;
    user_id: string;
    body: string;
    day: string;
    name: string;
  }[];

  const mine = reflections.find((r) => r.user_id === user.id);
  const unconfirmed = photos.filter((p) => !p.consent_checked).length;

  return (
    <Shell user={user} current="feed" back={{ href: "/app", label: "タイムラインに戻る" }}>
      <Flash message={m} />

      <div className="dhead">
        <Badge kind={a.visibility === "public" ? "pub" : "int"}>
          {a.visibility === "public" ? "公開中" : "内部のみ"}
        </Badge>
        <h1>{a.title}</h1>
        <div className="dmeta">
          <span className="tnum">{mdDate(a.date)}</span>
          <span>{a.place || "場所未設定"}</span>
          <span className="tnum">
            振り返り {reflections.length}/{members}
          </span>
        </div>
        <p className="dsum">{a.summary}</p>
      </div>

      {/* 写真は Google Drive などのリンクを置く */}
      <section className="sec">
        <SectionHead en="Photos" jp="写真" count={photos.length} />
        {photos.length ? (
          <div className="stack tight">
            {photos.map((p) => {
              let host = "リンク";
              try {
                host = new URL(p.url).hostname.replace(/^www\./, "");
              } catch {
                /* 壊れたURLでもカードは出す */
              }
              return (
                <div key={p.id} className="plink">
                  <a className="t" href={p.url} target="_blank" rel="noopener noreferrer">
                    <span className="n">{p.label || "写真アルバム"}</span>
                    <span className="h">{host} ↗</span>
                  </a>
                  {editor ? (
                    <>
                      <form action={togglePhotoConsent.bind(null, p.id)}>
                        <button className={`cs ${p.consent_checked ? "ok" : "no"}`} type="submit">
                          {p.consent_checked ? "確認済" : "未確認"}
                        </button>
                      </form>
                      <form action={deletePhotoLink.bind(null, p.id)}>
                        <button className="x" type="submit" aria-label="外す">
                          ×
                        </button>
                      </form>
                    </>
                  ) : (
                    <span className={`cs ${p.consent_checked ? "ok" : "no"}`}>
                      {p.consent_checked ? "確認済" : "未確認"}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <Empty>
            写真はまだありません。Google Drive や Google フォトのアルバムを共有リンクにして貼ってください。
          </Empty>
        )}

        <details className="disc">
          <summary>写真リンクを追加</summary>
          <form className="form" action={addPhotoLink.bind(null, id, null)}>
            <div className="field">
              <label htmlFor="purl">
                URL <span className="jp">共有リンク</span>
                <span className="req">必須</span>
              </label>
              <input id="purl" type="text" name="url" required autoComplete="off" placeholder="https://drive.google.com/..." />
              <p className="hint">Drive側で「リンクを知っている人」の共有設定にしてから貼ってください。</p>
            </div>
            <div className="field">
              <label htmlFor="plabel">
                Label <span className="jp">ラベル</span>
                <span className="opt">任意</span>
              </label>
              <input id="plabel" type="text" name="label" autoComplete="off" placeholder="第9回ゼミ 当日の写真" />
            </div>
            <button className="btn" type="submit">
              追加する
            </button>
          </form>
        </details>

        <p className="whisper" style={{ marginTop: 11 }}>
          写り込みの確認フラグは<b>記録だけ</b>です。実際に誰が見られるかは Drive 側の共有設定で決まります。
          確認が済むまで、共有範囲をゼミ内に絞っておいてください。
          {unconfirmed ? `いま未確認が ${unconfirmed}件あります。` : ""}
        </p>
      </section>

      <section className="sec">
        <SectionHead en="Visitors" jp="来訪者" count={visitors.length} />
        {visitors.length ? (
          visitors.map((v) => (
            <div key={v.id} className="vis">
              <Avatar name={v.name} kind="guest" />
              <div>
                <div className="n">{v.name}</div>
                <div className="o">
                  {v.org || "所属未登録"} / {v.title || "—"}
                </div>
              </div>
              <span className="c">{v.times}回目</span>
            </div>
          ))
        ) : (
          <Empty>この回の来訪者は登録されていません。</Empty>
        )}
        <details className="disc">
          <summary>来訪者を追加</summary>
          <form className="form" action={addVisitor.bind(null, id, null)}>
            <div className="field">
              <label htmlFor="vname">
                Name <span className="jp">名前</span>
                <span className="req">必須</span>
              </label>
              <input id="vname" type="text" name="name" required autoComplete="off" placeholder="名前だけでOK" />
            </div>
            <div className="field">
              <label htmlFor="vorg">
                Org <span className="jp">所属</span>
                <span className="opt">任意</span>
              </label>
              <input id="vorg" type="text" name="org" autoComplete="off" />
            </div>
            <div className="field">
              <label htmlFor="vtitle">
                Title <span className="jp">役職</span>
                <span className="opt">任意</span>
              </label>
              <input id="vtitle" type="text" name="title" autoComplete="off" />
            </div>
            <Whisper>既定は内部のみ。公開面に出すかは氏名・所属・役職それぞれで運営が設定します。</Whisper>
            <button className="btn" type="submit">
              追加する
            </button>
          </form>
        </details>
      </section>

      <section className="sec">
        <SectionHead en="Learnings" jp="澤さんからの学び" count={learnings.length} />
        {learnings.length ? (
          <div className="stack">
            {learnings.map((l) => (
              <LearnCard key={l.id} l={l} />
            ))}
          </div>
        ) : (
          <Empty>まだ登録されていません。発言を引用の形で切り出せます。</Empty>
        )}
        <details className="disc">
          <summary>学びを追加</summary>
          <form className="form" action={addLearning.bind(null, id, null)}>
            <div className="field">
              <label htmlFor="quote">
                Quote <span className="jp">引用</span>
                <span className="req">必須</span>
              </label>
              <textarea id="quote" name="quote" rows={4} required placeholder="言われたことをそのまま書く" />
            </div>
            <div className="field">
              <label htmlFor="context">
                Context <span className="jp">文脈</span>
                <span className="opt">任意・1行</span>
              </label>
              <input id="context" type="text" name="context" autoComplete="off" placeholder="どういう場面で出た言葉か" />
            </div>
            <div className="field">
              <label htmlFor="speaker">
                Speaker <span className="jp">誰の言葉か</span>
              </label>
              <select id="speaker" name="speaker_kind" defaultValue="sawa">
                <option value="sawa">澤さん</option>
                <option value="guest">ゲスト</option>
                <option value="member">ゼミ生</option>
              </select>
            </div>
            <Whisper>引用カードとして保存されます。公開の判断は運営が行います。</Whisper>
            <button className="btn" type="submit">
              保存する
            </button>
          </form>
        </details>
      </section>

      <section className="sec">
        <SectionHead en="Reflections" jp="振り返り" count={`${reflections.length}/${members}人`} />

        {!mine ? (
          <div style={{ marginBottom: 16 }}>
            <DraftForm action={saveReflection.bind(null, id, null)} draftKey={`refl-${id}`} submitLabel="保存する">
              <div className="field">
                <label htmlFor="body">
                  Your reflection <span className="jp">あなたの振り返り</span>
                  <span className="req">必須</span>
                </label>
                <textarea
                  id="body"
                  name="body"
                  rows={7}
                  required
                  placeholder={"印象に残ったこと\n自分はどう動いたか\n次に試すこと"}
                />
              </div>
              <Whisper>この内容は公開面に出ません。公開に切り替えることもできません。</Whisper>
            </DraftForm>
          </div>
        ) : null}

        {reflections.map((r) => (
          <div key={r.id} className={`refl${r.user_id === user.id ? " mine" : ""}`}>
            <div className="rh">
              <Avatar name={r.name} me={r.user_id === user.id} />
              <span className="who">{r.name}</span>
              <span className="tnum">{mdDate(r.day)}</span>
            </div>
            <p className="rb">{r.body}</p>
          </div>
        ))}

        {mine ? (
          <details className="disc">
            <summary>自分の振り返りを編集</summary>
            <form className="form" action={saveReflection.bind(null, id, null)}>
              <div className="field">
                <label htmlFor="mybody">
                  Your reflection <span className="jp">あなたの振り返り</span>
                </label>
                <textarea id="mybody" name="body" rows={7} required defaultValue={mine.body} />
              </div>
              <button className="btn" type="submit">
                更新する
              </button>
            </form>
          </details>
        ) : null}

        {!reflections.length ? <Empty>まだ誰も書いていません。最初の1人になれます。</Empty> : null}
      </section>

      {editor ? (
        <section className="sec">
          <Link className="btn ghost" href={`/app/activities/${id}/publish`}>
            {a.visibility === "public" ? "公開を取り消す" : "公開に切り替える"}（運営）
          </Link>
        </section>
      ) : null}
    </Shell>
  );
}
