import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { Shell } from "@/components/Shell";
import { Avatar, Badge, Empty, Flash, SectionHead } from "@/components/ui";
import { CopyLink } from "@/components/CopyLink";
import { canEdit, currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { addSchedule, deleteSchedule, inviteMember, reissueLink, renameMember } from "@/lib/actions";

export const metadata = { title: "運営" };

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ m?: string; issued?: string; token?: string; fresh?: string }>;
}) {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (!canEdit(user)) redirect("/app");
  const sp = await searchParams;
  const isAdmin = user.role === "admin";

  const users = (await sql`
    SELECT name, email, role, last_login_at::date::text AS last_login FROM users ORDER BY created_at`) as {
    name: string;
    email: string;
    role: string;
    last_login: string | null;
  }[];
  const sched = (await sql`SELECT date::text AS date, label FROM schedule ORDER BY date DESC LIMIT 24`) as {
    date: string;
    label: string | null;
  }[];
  const [{ n: pending }] = (await sql`
    SELECT COUNT(*)::int AS n FROM photos WHERE NOT consent_checked`) as { n: number }[];
  const admins = users.filter((u) => u.role === "admin").length;

  let issuedUrl: string | null = null;
  if (sp.issued && sp.token) {
    const h = await headers();
    const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
    const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
    issuedUrl = `${proto}://${host}/auth/callback?token=${sp.token}`;
  }

  return (
    <Shell user={user} current="admin">
      <Flash message={sp.m} />
      <div className="pagehead">
        <p className="eyebrow">Admin</p>
        <h1>運営</h1>
        <p className="lede">メンバー、ゼミ開催日、公開待ちの確認。</p>
      </div>

      {issuedUrl ? (
        <div className="issued">
          <div className="k">
            {sp.fresh ? "招待しました" : "ログインリンクを再発行しました"} — {sp.issued}
          </div>
          <p>
            このリンクを本人に渡してください。<b>1回使うと無効</b>になり、7日で切れます。
          </p>
          <CopyLink url={issuedUrl} />
          <p className="warn">
            リンクを持っている人はそのアカウントとしてログインできます。本人にだけ、1対1で渡してください。
          </p>
        </div>
      ) : null}

      {admins < 2 ? (
        <div className="flash err">
          管理者が {admins}人です。代替わりで引き継げなくなるため、2人以上にしてください（SPEC 10章）。
        </div>
      ) : null}
      {pending ? (
        <div className="flash ok">
          写り込み未確認の写真リンクが {pending}件あります。活動ログから確認できます。
        </div>
      ) : null}

      <section className="sec">
        <SectionHead en="Members" jp="メンバー" count={users.length} />
        <div className="stack tight">
          {users.map((u) => (
            <div key={u.email} className="mcard">
              <div className="top">
                <Avatar name={u.name} />
                <div className="who">
                  <div className="n">{u.name}</div>
                  <div className="e">{u.email}</div>
                </div>
                <Badge kind={u.role === "member" ? "int" : "pub"}>{u.role}</Badge>
              </div>
              <div className="bot">
                <span className="tnum">{u.last_login ? `最終ログイン ${u.last_login}` : "未ログイン"}</span>
                {isAdmin ? (
                  <>
                    <form className="rename" action={renameMember.bind(null, u.email, null)}>
                      <input type="text" name="name" defaultValue={u.name} aria-label={`${u.name} の表示名`} />
                      <button type="submit">名前を変える</button>
                    </form>
                    <form action={reissueLink.bind(null, u.email)}>
                      <button className="linkbtn" type="submit">
                        リンク発行
                      </button>
                    </form>
                  </>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      </section>

      {isAdmin ? (
        <section className="sec">
          <details className="disc" open>
            <summary>メンバーを招待する</summary>
            <form className="form" action={inviteMember.bind(null, null)}>
              <div className="field">
                <label htmlFor="iemail">
                  Email <span className="jp">メールアドレス</span>
                  <span className="req">必須</span>
                </label>
                <input id="iemail" type="email" name="email" required placeholder="you@example.com" />
                <p className="hint">
                  卒業後も使えるよう、大学メールに限定していません（SPEC 8章）。メール送信を設定するまでは、
                  発行されたリンクをLINEなどで本人に渡してください。
                </p>
              </div>
              <div className="field">
                <label htmlFor="iname">
                  Name <span className="jp">名前</span>
                  <span className="opt">任意</span>
                </label>
                <input id="iname" type="text" name="name" />
              </div>
              <div className="field">
                <label htmlFor="irole">
                  Role <span className="jp">権限</span>
                </label>
                <select id="irole" name="role" defaultValue="member">
                  <option value="member">member — 投稿と閲覧</option>
                  <option value="editor">editor — 公開判断と写真確認</option>
                  <option value="admin">admin — 招待と引き継ぎ</option>
                </select>
              </div>
              <button className="btn" type="submit">
                招待する
              </button>
            </form>
          </details>
        </section>
      ) : null}

      <section className="sec">
        <SectionHead en="Schedule" jp="ゼミ開催日" count={sched.length} />
        <p className="whisper" style={{ marginBottom: 12 }}>
          登録した日はカレンダーに出ます。その日の活動ログがないと「記録の抜け」として赤く出ます。
        </p>
        {sched.length ? (
          <div className="stack tight">
            {sched.map((s) => (
              <div key={s.date} className="mcard">
                <div className="top">
                  <span className="tnum" style={{ fontWeight: 700 }}>
                    {s.date}
                  </span>
                  <span className="who" style={{ color: "var(--ink-3)", fontSize: 12.5 }}>
                    {s.label ?? ""}
                  </span>
                  <form action={deleteSchedule.bind(null, s.date)}>
                    <button className="linkbtn" type="submit" style={{ color: "var(--flag)" }}>
                      取り消す
                    </button>
                  </form>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <Empty>まだ登録されていません。</Empty>
        )}
        <details className="disc">
          <summary>開催日を登録する</summary>
          <form className="form" action={addSchedule.bind(null, null)}>
            <div className="field">
              <label htmlFor="sdate">
                Date <span className="jp">日付</span>
                <span className="req">必須</span>
              </label>
              <input id="sdate" type="date" name="date" required />
            </div>
            <div className="field">
              <label htmlFor="slabel">
                Label <span className="jp">ラベル</span>
                <span className="opt">任意</span>
              </label>
              <input id="slabel" type="text" name="label" placeholder="第9回" />
            </div>
            <button className="btn" type="submit">
              登録する
            </button>
          </form>
        </details>
      </section>
    </Shell>
  );
}
