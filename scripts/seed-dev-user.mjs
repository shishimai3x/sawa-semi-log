// 共同開発用アカウントを1つ用意する。AUTH_BYPASS=1 のときここにログインする
import { neon } from "@neondatabase/serverless";
const sql = neon(process.env.DATABASE_URL);
await sql`
  INSERT INTO users (id, email, name, role)
  VALUES ('u_dev_shared', 'dev@sawa-semi-log.local', '共同開発アカウント', 'editor')
  ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name, role = EXCLUDED.role`;
const rows = await sql`SELECT name, role FROM users WHERE email = 'dev@sawa-semi-log.local'`;
console.log("✓", rows[0].name, "—", rows[0].role);
