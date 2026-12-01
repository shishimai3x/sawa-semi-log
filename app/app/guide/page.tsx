import { redirect } from "next/navigation";
import { Shell } from "@/components/Shell";
import { SectionHead } from "@/components/ui";
import { currentUser } from "@/lib/auth";

export const metadata = { title: "ガイド" };

const P = ({ children }: { children: React.ReactNode }) => (
  <p style={{ fontSize: 14, lineHeight: 1.9, color: "var(--ink-2)" }}>{children}</p>
);

export default async function GuidePage() {
  const user = await currentUser();
  if (!user) redirect("/login");

  return (
    <Shell user={user} current="me" back={{ href: "/app/me", label: "自分に戻る" }}>
      <div className="pagehead">
        <p className="eyebrow">Guide</p>
        <h1>書きかたと公開のルール</h1>
        <p className="lede">代が変わっても同じ使われかたをするように、口伝にせずここに置いています（SPEC 10章）。</p>
      </div>

      <section className="sec">
        <SectionHead en="何を書くか" />
        <P>
          活動ログの3行要約は「何をした / 何が起きた / 何が残った」。うまく書こうとしなくていいので、起きたことを
          そのまま置いてください。
          <br />
          振り返りは自分の視点だけで構いません。同じ回について複数人の見かたが並ぶことに意味があります。
        </P>
      </section>

      <section className="sec">
        <SectionHead en="公開の判断" />
        <P>
          既定はすべて内部のみ。公開に切り替えるのは運営だけです。
          <br />
          <b>振り返りは公開できません。</b>切り替える手段自体がありません。
          <br />
          写真は Google Drive などのリンクで持ちます。写り込みの確認フラグはこのアプリの記録で、実際に誰が見られるかは
          リンク先の共有設定で決まります。確認が済むまで共有範囲をゼミ内に絞ってください。
          <br />
          来訪者の氏名・所属・役職は、公開可にした項目だけが外に出ます。
        </P>
      </section>

      <section className="sec">
        <SectionHead en="引き継ぎ" />
        <P>
          管理者は常に2人以上。1人になると運営画面に警告が出ます。
          <br />
          代が変わるときは、新しいメンバーを招待し、運営を2〜3名任命し、前の運営を member に戻します。閲覧はそのまま
          残ります。
        </P>
      </section>
    </Shell>
  );
}
