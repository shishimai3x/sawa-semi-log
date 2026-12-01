# 共同開発のはじめかた

## 1. 動かす

```
git clone https://github.com/shishimai3x/sawa-semi-log.git
cd sawa-semi-log
npm install
```

**本番の接続情報はもらわないこと。** 自分用のデータベースを作って動かす。
無料で、カードもいらない。

1. https://neon.tech に登録してプロジェクトを作る
2. Connection string をコピー
3. `cp .env.example .env.local` して `DATABASE_URL` に貼る

```
npm run db:push
ALLOW_SEED=1 npm run db:seed
npm run dev
```

http://localhost:3000 を開く。`AUTH_BYPASS=1` なのでログイン不要で入れる。

本番のデータベースは触らない。自分のDBで作って、PRを出す。
マージされたらVercelが本番にデプロイする。

## 2. 直す

**先にブランチを切る。** AIに任せる前に切っておくと、main への誤爆が起きない。

```
git switch main && git pull
git switch -c なにを直すか
```

AIエージェントに渡すときは、最初に `@README.md @SPEC.md を読んで` と言う。
README の「変えてはいけないこと」を読ませないと、仕様を壊す提案をしてくる。

- `app/` … 画面（Next.js App Router。ほぼ Server Components）
- `components/` … 画面をまたいで使う部品
- `lib/db.ts` … Neon への問い合わせ
- `lib/actions.ts` … フォームの処理（Server Actions）
- `app/globals.css` … デザインシステム。色・文字・部品のCSSは全部ここ
- `schema.sql` … テーブル定義。変えたら `npm run db:push`

型チェックは `npx tsc --noEmit`。

## 3. 出す

```
git push -u origin なにを直すか
```

```
gh pr create
```

PRの説明に「何を・なぜ」と「AIに書かせた部分」を書く。
VercelがPRごとにプレビューURLを作るので、**実物を開いてから**マージする。
マージは本人以外が押す。`main` に直接pushしない。

## 気をつけること

- **振り返り（reflections）は公開できない仕様。** テーブルに visibility カラムを足さない
- **写真は外部リンク。** ファイルはアップロードしない
- **既定はすべて内部のみ。** 公開は運営が明示的に切り替えたものだけ
- デザインは `app/globals.css` のトークンから引く。コンポーネントに色を直書きしない
- 迷ったら [SPEC.md](SPEC.md) を見る。12章に「まだ決めていないこと」がある

## いまの状態

- 本番: https://sawa-semi-log.vercel.app
- **ログイン不要モードが有効。** ゼミ生に配る前に `AUTH_BYPASS` を外す
- `MEMBER_COUNT` は仮の7
