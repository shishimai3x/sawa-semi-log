// 自分のデータベースに、動かすのに最低限いるデータを入れる。
// 本番に誤って流さないよう、ALLOW_SEED=1 がないと動かない。
import { neon } from "@neondatabase/serverless";

if (process.env.ALLOW_SEED !== "1") {
  console.error(
    "ALLOW_SEED=1 を付けて実行してください。\n" +
      "  ALLOW_SEED=1 npm run db:seed\n" +
      "本番のデータベースに向いていないか、先に確認すること。"
  );
  process.exit(1);
}

const sql = neon(process.env.DATABASE_URL);

const existing = await sql`SELECT COUNT(*)::int AS n FROM activities`;
if (existing[0].n > 0) {
  console.error(`活動ログがすでに ${existing[0].n}件あります。本番のデータベースではありませんか？`);
  console.error("それでも入れる場合は、先に中身を確認してください。");
  process.exit(1);
}

// AUTH_BYPASS=1 のときログインするアカウント
await sql`
  INSERT INTO users (id, email, name, role)
  VALUES ('u_dev_shared', 'dev@sawa-semi-log.local', '共同開発アカウント', 'editor')
  ON CONFLICT (email) DO NOTHING`;

// 自分用の管理者。運営画面を触るときに使う
await sql`
  INSERT INTO users (id, email, name, role)
  VALUES ('u_dev_admin', 'admin@sawa-semi-log.local', 'ローカル管理者', 'admin')
  ON CONFLICT (email) DO NOTHING`;

// 画面が空だと作りにくいので、サンプルを1件だけ
await sql`
  INSERT INTO activities (id, date, title, place, summary, created_by)
  VALUES ('a_sample', CURRENT_DATE, 'サンプルの活動ログ', '教室A',
    'これはローカル用のサンプルです。\n消して構いません。\n必要なのは日付・タイトル・3行要約の3つだけです。',
    'u_dev_shared')
  ON CONFLICT (id) DO NOTHING`;

console.log("入れました。npm run dev で http://localhost:3000 を開いてください。");
