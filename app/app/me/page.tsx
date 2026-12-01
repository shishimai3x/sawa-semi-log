import Link from "next/link";
import { redirect } from "next/navigation";
import { Shell } from "@/components/Shell";
import { Empty, Flash, SectionHead, mdDate } from "@/components/ui";
import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { logout } from "@/lib/actions";

export const metadata = { title: "自分" };

export default async function MePage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const user = await currentUser();
  if (!user) redirect("/login");
  const { m } = await searchParams;

  const mine = (await sql`
    SELECT r.id, r.body, a.id AS activity_id, a.title, a.date::text AS date
    FROM reflections r JOIN activities a ON a.id = r.activity_id
    WHERE r.user_id = ${user.id} ORDER BY a.date DESC`) as {
    id: string;
    body: string;
    activity_id: string;
    title: string;
    date: string;
  }[];

  const todo = (await sql`
    SELECT a.id, a.title, a.date::text AS date FROM activities a
    WHERE NOT EXISTS (SELECT 1 FROM reflections r WHERE r.activity_id = a.id AND r.user_id = ${user.id})
    ORDER BY a.date DESC`) as { id: string; title: string; date: string }[];

  return (
    <Shell user={user} current="me">
      <Flash message={m} />
      <div className="pagehead">
        <p className="eyebrow">{user.role}</p>
        <h1>{user.name}</h1>
        <p className="lede">{user.email}</p>
      </div>

      {todo.length ? (
        <div className="todo" style={{ marginBottom: 20 }}>
          <div className="h">
            <span className="dot" />
            未記入の振り返りが {todo.length}件
          </div>
          <div className="row">
            {todo.map((a) => (
              <Link key={a.id} href={`/app/activities/${a.id}`}>
                <span className="tnum">{mdDate(a.date)}</span>
                {a.title}
              </Link>
            ))}
          </div>
        </div>
      ) : null}

      <section className="sec">
        <SectionHead en="My reflections" jp="書いた振り返り" count={mine.length} />
        {mine.length ? (
          mine.map((r) => (
            <div key={r.id} className="refl">
              <div className="rh">
                <span className="tnum">{mdDate(r.date)}</span>
                <Link className="who" href={`/app/activities/${r.activity_id}`} style={{ textDecoration: "none" }}>
                  {r.title}
                </Link>
              </div>
              <p className="rb" style={{ paddingLeft: 0 }}>
                {r.body}
              </p>
            </div>
          ))
        ) : (
          <Empty>まだ書いていません。</Empty>
        )}
      </section>

      <section className="sec" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <Link className="btn ghost" href="/app/guide">
          書きかたと公開のルール
        </Link>
        <form action={logout}>
          <button className="btn ghost" type="submit">
            ログアウト
          </button>
        </form>
      </section>
    </Shell>
  );
}
