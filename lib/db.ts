import { neon } from "@neondatabase/serverless";

/** Neon(Postgres)。Vercelの環境変数 DATABASE_URL を使う */
export const sql = neon(process.env.DATABASE_URL!);

export const nowISO = () => new Date().toISOString();

/** JSTの今日。日付はJSTで切る（ゼミは日本時間で開かれる） */
export function todayISO(): string {
  return new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
}

export type Role = "member" | "editor" | "admin";

export type User = {
  id: string;
  name: string;
  email: string;
  role: Role;
};

export type Activity = {
  id: string;
  date: string;
  title: string;
  place: string | null;
  summary: string;
  visibility: "internal" | "public";
};

export type ActivityRow = Activity & {
  reflection_count: number;
  photo_count: number;
  learning_count: number;
  mine: number;
  guests: string | null;
  first_quote: string | null;
};

export type Learning = {
  id: string;
  quote: string;
  context: string | null;
  speaker_kind: "sawa" | "guest" | "member";
  speaker_name: string | null;
  visibility: "internal" | "public";
  activity_id: string | null;
};

export type PhotoLink = {
  id: string;
  url: string;
  label: string | null;
  consent_checked: boolean;
};

/** 一覧用。自分が振り返りを書いたかどうかも一緒に取る */
export async function listActivities(userId: string): Promise<ActivityRow[]> {
  return (await sql`
    SELECT a.id, a.date::text AS date, a.title, a.place, a.summary, a.visibility,
      (SELECT COUNT(*) FROM reflections r WHERE r.activity_id = a.id)::int AS reflection_count,
      (SELECT COUNT(*) FROM photos p WHERE p.activity_id = a.id)::int AS photo_count,
      (SELECT COUNT(*) FROM learnings l WHERE l.activity_id = a.id)::int AS learning_count,
      (SELECT COUNT(*) FROM reflections r WHERE r.activity_id = a.id AND r.user_id = ${userId})::int AS mine,
      (SELECT string_agg(v.name || CASE WHEN COALESCE(v.org,'') <> '' THEN '（' || v.org || '）' ELSE '' END, '、')
         FROM visits vi JOIN visitors v ON v.id = vi.visitor_id WHERE vi.activity_id = a.id) AS guests,
      (SELECT l.quote FROM learnings l WHERE l.activity_id = a.id ORDER BY l.created_at LIMIT 1) AS first_quote
    FROM activities a
    ORDER BY a.date DESC, a.created_at DESC
  `) as ActivityRow[];
}

export async function listSoloLearnings(): Promise<(Learning & { date: string })[]> {
  return (await sql`
    SELECT id, quote, context, speaker_kind, speaker_name, visibility, activity_id,
           created_at::date::text AS date
    FROM learnings WHERE activity_id IS NULL ORDER BY created_at DESC
  `) as (Learning & { date: string })[];
}
