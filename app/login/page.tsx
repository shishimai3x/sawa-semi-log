import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/Shell";
import { Flash } from "@/components/ui";
import { currentUser } from "@/lib/auth";
import { requestLogin } from "@/lib/actions";

export const metadata = { title: "ログイン" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ m?: string; sent?: string; dev?: string }>;
}) {
  if (await currentUser()) redirect("/app");
  const { m, sent, dev } = await searchParams;

  if (sent)
    return (
      <AuthShell>
        <h1>リンクを送りました</h1>
        <p className="lede">
          {sent} 宛にログイン用のリンクを送りました。15分以内に開いてください。
          <br />
          届かないときは迷惑メールを確認してください。
        </p>
        {dev ? (
          <div className="devlink">
            <div className="k">開発モード — メール未設定</div>
            <a href={dev}>{dev}</a>
          </div>
        ) : null}
        <p style={{ marginTop: 22 }}>
          <Link className="linkbtn" href="/login">
            別のメールアドレスで送る
          </Link>
        </p>
      </AuthShell>
    );

  return (
    <AuthShell>
      <h1>
        澤ゼミの記録に
        <br />
        ログインする
      </h1>
      <p className="lede">登録されたメールアドレスにログイン用のリンクを送ります。パスワードはありません。</p>
      <Flash message={m} kind={m?.startsWith("この") || m?.startsWith("いま") ? "err" : "ok"} />
      <form action={requestLogin.bind(null, null)}>
        <div className="field">
          <label htmlFor="email">
            Email <span className="jp">メールアドレス</span>
          </label>
          <input id="email" type="email" name="email" required autoComplete="email" placeholder="you@example.com" />
        </div>
        <button className="btn" type="submit">
          ログイン用リンクを送る
        </button>
      </form>
    </AuthShell>
  );
}
