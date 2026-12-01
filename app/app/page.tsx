import Link from "next/link";
import { redirect } from "next/navigation";
import { Shell } from "@/components/Shell";
import { ActivityCard, Flash, Icon, LearnCard, RailRow, mdDate } from "@/components/ui";
import { currentUser, memberCount } from "@/lib/auth";
import { listActivities, listSoloLearnings } from "@/lib/db";

export const metadata = { title: "タイムライン" };

const FILTERS = [
  ["all", "すべて"],
  ["activity", "活動"],
  ["learning", "学び"],
  ["photo", "写真"],
] as const;

export default async function TimelinePage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string; m?: string }>;
}) {
  const user = await currentUser();
  if (!user) redirect("/login");
  const { filter = "all", m } = await searchParams;
  const members = memberCount();

  const acts = await listActivities(user.id);
  const solo = await listSoloLearnings();
  const todo = acts.filter((a) => !a.mine);

  type Item = { key: string; date: string; kind: "a" | "l"; node: React.ReactNode };
  let items: Item[] = [];

  if (filter !== "learning")
    items = acts
      .filter((a) => (filter === "photo" ? a.photo_count > 0 : true))
      .map((a) => ({ key: a.id, date: a.date, kind: "a" as const, node: <ActivityCard a={a} members={members} /> }));

  if (filter === "all" || filter === "learning") {
    items.push(
      ...solo.map((l) => ({ key: l.id, date: l.date, kind: "l" as const, node: <LearnCard l={l} /> }))
    );
    if (filter === "learning")
      items.push(
        ...acts
          .filter((a) => a.learning_count > 0)
          .map((a) => ({ key: a.id, date: a.date, kind: "a" as const, node: <ActivityCard a={a} members={members} /> }))
      );
  }
  items.sort((x, y) => (x.date < y.date ? 1 : -1));

  return (
    <Shell user={user} current="feed">
      <Flash message={m} />

      {todo.length ? (
        <div className="todo">
          <div className="h">
            <span className="dot" />
            未記入の振り返りが {todo.length}件
          </div>
          <div className="row">
            {todo.slice(0, 6).map((a) => (
              <Link key={a.id} href={`/app/activities/${a.id}`}>
                <span className="tnum">{mdDate(a.date)}</span>
                {a.title}
              </Link>
            ))}
          </div>
        </div>
      ) : null}

      <div className="row" style={{ margin: "16px 0 14px", gap: 10, flexWrap: "wrap" }}>
        <div className="seg">
          <Link href="/app" aria-current="page">
            タイムライン
          </Link>
          <Link href="/app/calendar">カレンダー</Link>
        </div>
        <Link className="btn sm" href="/app/activities/new" style={{ marginLeft: "auto" }}>
          <Icon name="plus" size={15} /> 活動ログを追加
        </Link>
      </div>

      <div className="chips" style={{ marginBottom: 16 }}>
        {FILTERS.map(([k, label]) => (
          <Link key={k} className="chip" href={`/app?filter=${k}`} aria-current={filter === k ? "page" : undefined}>
            {label}
          </Link>
        ))}
      </div>

      {!acts.length && !solo.length ? (
        <div className="card" style={{ textAlign: "center", padding: "34px 20px" }}>
          <p style={{ fontSize: 15, fontWeight: 700 }}>まだ活動ログがありません</p>
          <p style={{ fontSize: 13, color: "var(--ink-2)", marginTop: 8, lineHeight: 1.8 }}>
            最初の1件を追加すると、ここに記録が並びはじめます。
            <br />
            必要なのは日付・タイトル・3行要約の3つだけです。
          </p>
          <div style={{ maxWidth: 280, margin: "18px auto 0" }}>
            <Link className="btn" href="/app/activities/new">
              最初の活動ログを追加する
            </Link>
          </div>
        </div>
      ) : !items.length ? (
        <p className="empty">この条件の投稿はまだありません。</p>
      ) : (
        <div className="feed">
          {items.map((i) => (
            <RailRow key={`${i.kind}-${i.key}`} date={i.date} kind={i.kind}>
              {i.node}
            </RailRow>
          ))}
        </div>
      )}
    </Shell>
  );
}
