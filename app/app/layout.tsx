import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";

/* ログインしていなければ、どの画面でもログインに戻す */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  if (!(await currentUser())) redirect("/login");
  return <>{children}</>;
}
