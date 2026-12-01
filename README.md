# 澤ゼミ活動ログ

澤ゼミの学び・記録を蓄積して共有する仕組み。

ゼミ紹介をするときに、ここから素材を引っ張り出すのが最短ルートになっている状態をつくる。
特定の人だけでなく、みんなが日頃から追加・確認でき、今の代だけでなく今後の澤ゼミでも使われること。

## 中身

| | |
|---|---|
| [SPEC.md](SPEC.md) | 仕様書 v0.1。目的・二層構造・情報構造・データモデル・画面仕様・フェーズ分け・未決事項 |
| [mock.html](mock.html) | 触れるモック。ブラウザで開くだけで動く（ダミーデータ・サーバ不要） |
| `src/` `public/` `schema.sql` | 本番アプリ。Cloudflare Workers + D1 + R2 |

## いま動くもの（フェーズ1 + カレンダー）

- メールのマジックリンクでログイン（パスワードなし・招待制）
- タイムライン: 活動ログ・学び・写真を日付レールに並べる。自分の未記入が上に出る
- カレンダー: ゼミ開催日と記録を突き合わせ、**開催日なのに活動ログがない日を「抜け」として赤く出す**
- 活動詳細: 3行要約 / 写真 / 来訪者 / 澤さんからの学び / 振り返り
- 振り返り: 1活動1人1件。**公開できない**（`reflections` に visibility カラムを置いていない）
- 写真: R2に保存。写り込み確認済になるまで公開対象に数えない
- 公開切替（運営のみ）: 何が出て何が出ないかを一覧で見せてから切り替える
- 運営: メンバー招待・権限・ゼミ開催日の登録。管理者が1人だと警告が出る

公開層（ログイン不要で見えるページ）はフェーズ2。まず内部で「書かれるか」を確かめる。

## 開発

```
npm install
npm run db:local
npm run dev
```

http://localhost:8788 を開く。**最初にログインした人が自動で admin になる**（以降は招待制）。
メール送信が未設定のあいだは、ログイン用リンクが画面にそのまま出る。

## 本番

**https://sawa-semi-log.202505q.workers.dev**

デプロイ済み。D1（`sawa-semi-log`）と `SESSION_SECRET` は設定済み。
残り2つ:

- **R2 が未有効。** 写真だけ使えない。ダッシュボードで R2 を有効にしたあと
  `npx wrangler r2 bucket create sawa-semi-log-photos` を実行し、`wrangler.jsonc` の
  `r2_buckets` のコメントを外して再デプロイする
- **メール送信が未設定。** `ENVIRONMENT` を `development` のままにしてあるので、
  ログイン用リンクは画面に出る。Resend を設定して `production` に切り替える

## はじめから作り直すとき

Cloudflareにログインした状態で、上から順に。

```
npx wrangler login
```

```
npx wrangler d1 create sawa-semi-log
```

出てきた `database_id` を `wrangler.jsonc` の `PLACEHOLDER` と差し替える。

```
npx wrangler r2 bucket create sawa-semi-log-photos
```

```
npm run db:remote
```

```
npx wrangler secret put SESSION_SECRET
```

```
npx wrangler secret put RESEND_API_KEY
```

`SESSION_SECRET` はランダムな長い文字列（`openssl rand -base64 32`）。未設定だと開発用の固定値になるので、本番では必ず入れる。
`RESEND_API_KEY` を入れるとマジックリンクがメールで届く。未設定なら画面にリンクが出たままになる。
`wrangler.jsonc` の `ENVIRONMENT` を `production` にすると、メールを送れなかったときに画面へリンクを出さなくなる。あわせて `MAIL_FROM` を送信元アドレスに、`MEMBER_COUNT` をゼミの人数に変える。

```
npm run deploy
```

## まだ決めていないこと

SPEC.md 12章。ゼミの人数、振り返りの問いの文言、リマインドの送り先など。
