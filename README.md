# simple-x

X（旧Twitter）風のとてもシンプルなWebアプリです。
メール+パスワードでサインアップ/ログインし、280文字以内の投稿が共有タイムラインに並びます。

- フロントエンド: 静的HTML + CSS + JavaScript（ビルド不要）
- バックエンド: [Supabase](https://supabase.com/)（認証 + Postgres + Realtime）
- ホスティング: GitHub Pages

## ディレクトリ構成

```
simple-x/
├── index.html        # 画面構造
├── style.css         # スタイル
├── app.js            # 認証/投稿ロジック
├── config.js         # SupabaseのURLと公開キー
├── .gitignore
└── README.md
```

## ローカルで動かす

```bash
cd simple-x
python3 -m http.server 8000
```

ブラウザで http://localhost:8000 を開くだけ。Node.js は不要です。

## Supabase 側のセットアップ

すでにこのリポジトリの `config.js` には開発用プロジェクトのURLと**公開可能（publishable）キー**が記載されています。
別のSupabaseプロジェクトを使いたい場合は以下を行ってください。

### 1. テーブル作成（SQL Editor で実行）

```sql
create table public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  content text not null check (char_length(content) between 1 and 280),
  created_at timestamptz not null default now()
);

alter table public.posts enable row level security;

create policy "authenticated can read all posts"
  on public.posts for select
  to authenticated using (true);

create policy "users insert own posts"
  on public.posts for insert
  to authenticated with check (auth.uid() = user_id);

create policy "users delete own posts"
  on public.posts for delete
  to authenticated using (auth.uid() = user_id);

create index posts_created_at_idx on public.posts (created_at desc);
```

### 2. Realtime を有効化

Supabase ダッシュボード → **Database → Publications → `supabase_realtime`** で `posts` テーブルを追加。

### 3. config.js を書き換え

```js
window.SUPABASE_URL = "https://<your-project-ref>.supabase.co";
window.SUPABASE_PUBLISHABLE_KEY = "sb_publishable_xxx"; // または legacy の anon JWT
```

### 4.（任意）メール確認のON/OFF

サインアップ時に確認メールを必須にするかは
**Authentication → Sign In / Sign Up → "Confirm email"** で切り替えできます。
開発中はOFFにすると動作確認が楽です。

## 鍵の取り扱いについて（重要）

- `config.js` に書かれているのは **publishable（anon）キー** です。Supabase のクライアント側コードに埋め込むことを公式に想定された鍵で、データ保護はテーブルに設定された **Row Level Security（RLS）** ポリシーで担保されます。GitHub に公開して問題ありません。
- いっぽう **`service_role` キー** はDB全権限を持つ管理者鍵です。**絶対にこのリポジトリにコミットしないでください**。クライアント側コードに登場させてはいけません（漏洩した場合は Supabase ダッシュボードで即ローテーションしてください）。
- `.gitignore` で `.env` 系ファイルを除外しています。Supabase の MCP/CLI で扱うようなトークンはローカルの安全な場所にのみ保管してください。

## デプロイ（GitHub Pages）

1. このディレクトリを git 初期化してリモート（GitHub）にpush
2. リポジトリの **Settings → Pages → Source** を `Deploy from a branch / main / (root)` に
3. 公開URL（`https://<user>.github.io/simple-x/`）にアクセス

## 機能

- メール+パスワードでのサインアップ/ログイン/ログアウト
- 280文字以内の投稿（文字数カウンタつき）
- 全ユーザーの投稿が新しい順に並ぶタイムライン
- 自分の投稿のみ削除可能（RLSで保証）
- Supabase Realtime で他ユーザーの新規投稿/削除も自動反映

## 想定外のこと（簡易版なのでやっていません）

- ユーザープロフィール（名前/アイコン）。タイムラインでは UUID 先頭8桁を `#abc12345` 形式で表示
- フォロー機能、いいね、リプライ、画像投稿
- ページネーション（最新100件のみ表示）
- パスワードリセット
