// schema.sql を DATABASE_URL のデータベースに流す
import { readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL がありません。`vercel env pull .env.local` を先に実行してください。");
  process.exit(1);
}
const sql = neon(url);

const statements = readFileSync(new URL("../schema.sql", import.meta.url), "utf8")
  .split(/;\s*$/m)
  .map((chunk) =>
    // 先頭のコメント行を落としてから、中身が残っているものだけ流す
    chunk
      .split("\n")
      .filter((line) => !line.trim().startsWith("--"))
      .join("\n")
      .trim()
  )
  .filter(Boolean);

for (const s of statements) {
  await sql.query(s);
  console.log("✓", s.split("\n")[0].slice(0, 70));
}
console.log(`\n${statements.length}件のステートメントを流しました。`);
