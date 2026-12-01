import Link from "next/link";
import { redirect } from "next/navigation";
import { Shell } from "@/components/Shell";
import { Flash } from "@/components/ui";
import { currentUser } from "@/lib/auth";
import { todayISO } from "@/lib/db";
import { createActivity } from "@/lib/actions";
import { DraftForm } from "@/components/DraftForm";

export const metadata = { title: "活動ログを追加" };

export default async function NewActivityPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; m?: string }>;
}) {
  const user = await currentUser();
  if (!user) redirect("/login");
  const { date, m } = await searchParams;

  return (
    <Shell user={user} current="feed" back={{ href: "/app", label: "タイムラインに戻る" }}>
      <Flash message={m} kind="err" />
      <div className="pagehead">
        <p className="eyebrow">New activity</p>
        <h1>活動ログを追加</h1>
        <p className="lede">
          必須は日付・タイトル・3行要約の3つだけ。写真・来訪者・学びは、保存したあとから足せます。
        </p>
      </div>

      <DraftForm action={createActivity.bind(null, null)} draftKey="new-activity" submitLabel="保存する">
        <div className="field">
          <label htmlFor="date">
            Date <span className="jp">日付</span>
            <span className="req">必須</span>
          </label>
          <input id="date" type="date" name="date" defaultValue={date || todayISO()} required />
        </div>
        <div className="field">
          <label htmlFor="title">
            Title <span className="jp">タイトル</span>
            <span className="req">必須</span>
          </label>
          <input id="title" type="text" name="title" placeholder="第9回ゼミ" required autoComplete="off" />
        </div>
        <div className="field">
          <label htmlFor="summary">
            Summary <span className="jp">3行要約</span>
            <span className="req">必須</span>
          </label>
          <textarea id="summary" name="summary" rows={5} required placeholder={"何をした\n何が起きた\n何が残った"} />
          <p className="hint">公開面に出るのはこの3行だけです。</p>
        </div>
        <div className="field">
          <label htmlFor="place">
            Place <span className="jp">場所</span>
            <span className="opt">任意</span>
          </label>
          <input id="place" type="text" name="place" placeholder="教室△△" autoComplete="off" />
        </div>
        <div className="field">
          <label htmlFor="visitor">
            Visitor <span className="jp">来訪者</span>
            <span className="opt">任意</span>
          </label>
          <input id="visitor" type="text" name="visitor" placeholder="名前だけでOK" autoComplete="off" />
          <p className="hint">所属や役職はあとから足せます。</p>
        </div>
      </DraftForm>

      <div style={{ marginTop: 12 }}>
        <Link className="btn ghost" href="/app">
          やめる
        </Link>
      </div>
    </Shell>
  );
}
