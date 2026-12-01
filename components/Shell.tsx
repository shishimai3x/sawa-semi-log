import Link from "next/link";
import type { ReactNode } from "react";
import type { User } from "@/lib/db";
import { Avatar, Icon } from "./ui";

/* アプリの骨。デスクトップは左サイドバー、モバイルは下タブ */

const NAV = [
  { href: "/app", key: "feed", label: "タイムライン" },
  { href: "/app/calendar", key: "cal", label: "カレンダー" },
  { href: "/app/me", key: "me", label: "自分" },
] as const;

function Brand() {
  return (
    <Link className="brand" href="/app">
      <span className="glyph">澤</span>
      <span>澤ゼミ活動ログ</span>
    </Link>
  );
}

export function Shell({
  user,
  current,
  back,
  children,
}: {
  user: User;
  current: string;
  back?: { href: string; label: string };
  children: ReactNode;
}) {
  const items = [...NAV] as { href: string; key: string; label: string }[];
  if (user.role === "editor" || user.role === "admin")
    items.push({ href: "/app/admin", key: "admin", label: "運営" });

  return (
    <>
      <div className="app">
        <aside className="side">
          <Brand />
          <nav>
            {items.map((n) => (
              <Link
                key={n.key}
                className="navitem"
                href={n.href}
                aria-current={current === n.key ? "page" : undefined}
              >
                <span className="i">
                  <Icon name={n.key} size={18} />
                </span>
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="foot">
            <Link className="me" href="/app/me">
              <Avatar name={user.name} me />
              <span className="t">
                <span className="n">{user.name}</span>
                <span className="r">{user.role}</span>
              </span>
            </Link>
          </div>
        </aside>

        <div>
          <header className="topbar">
            {back ? (
              <Link className="iconbtn" href={back.href} aria-label={back.label}>
                <Icon name="back" size={19} />
              </Link>
            ) : null}
            <Brand />
          </header>
          <main className="main">{children}</main>
        </div>
      </div>

      <nav className="tabs">
        {items.map((n) => (
          <Link key={n.key} className="tab" href={n.href} aria-current={current === n.key ? "page" : undefined}>
            <span className="i">
              <Icon name={n.key} size={20} />
            </span>
            {n.label}
          </Link>
        ))}
      </nav>
    </>
  );
}

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="auth">
      <div className="authbox">
        <div className="brand">
          <span className="glyph">澤</span>
          <span>澤ゼミ活動ログ</span>
        </div>
        {children}
      </div>
    </div>
  );
}
