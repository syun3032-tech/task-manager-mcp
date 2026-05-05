# Setup playbook for Claude Code

> **このファイルは Claude Code 向けのセットアップ手順書です。**
> ユーザがこのリポで `claude` を起動して「セットアップして」と言ったら、
> あなた（Claude）はこのファイルを最後まで読んで、ユーザと対話しながら
> 順番に進めてください。人間が読んでも分かるように書いてあります。

---

## あなた（Claude Code）への指示

このリポジトリは Next.js のタスク管理アプリ + MCP サーバです。
ユーザの目的は「自分の Firebase プロジェクトに紐付けて、ローカルで動かし、
Claude（あなた）から MCP 経由でタスクを操作できるようにすること」です。

セットアップは大きく **6フェーズ** あります。各フェーズの先頭でユーザに
状況を確認し、不要ならスキップしてください：

1. 前提チェック（CLI ツール / Node バージョン / 既存セットアップ）
2. 依存インストール
3. Firebase プロジェクト作成 + Web アプリ登録 + 環境変数
4. Firestore ルール / インデックスのデプロイ
5. MCP サーバ用のサービスアカウント発行 + ビルド + Claude 設定への登録
6. 動作確認

進める時のお作法：
- 破壊的なコマンド（`firebase init` で既存ファイル上書き、`rm` 系）の前は必ず確認
- インタラクティブな CLI（`firebase login`、`gcloud auth login` 等）は
  ユーザに **「プロンプトで `!firebase login` と打って」** とお願いする
  （Claude Code では `!` プレフィックスで対話コマンドが直接実行できる）
- ユーザの認証情報・APIキーは `.gitignore` 済みのファイル経由で受け取り、
  会話に貼らせない（誤ってトランスクリプトに残るのを防ぐ）

---

## フェーズ 1: 前提チェック

まず以下を並列で確認してください（Bash 1回で OK）：

```bash
node -v
npm -v
which firebase || echo "no firebase cli"
test -f .env.local && echo "env exists" || echo "no env"
test -f mcp-server/serviceAccountKey.json && echo "sa exists" || echo "no sa"
test -d node_modules && echo "deps ok" || echo "no deps"
test -d mcp-server/dist && echo "mcp built" || echo "mcp not built"
```

判定：
- **Node が 20 未満** → `nvm install 20 && nvm use 20` を案内
- **firebase CLI がない** → `npm install -g firebase-tools` を案内
- **`.env.local` がもうある** → 既存セットアップなのでフェーズ3はスキップ可能か確認
- **全部揃ってる** → ユーザに「もうセットアップ済みっぽいですが何をしますか？」と聞く

---

## フェーズ 2: 依存インストール

```bash
npm install
cd mcp-server && npm install && cd ..
```

両方終わったら次へ。

---

## フェーズ 3: Firebase プロジェクト作成 + 環境変数

### 3-1. Firebase ログイン

ユーザのプロンプトで実行してもらう（Claude が直接 spawn すると対話できない）：

```
!firebase login
```

### 3-2. プロジェクトを用意

ユーザに聞く：「**新規 Firebase プロジェクトを作りますか？それとも既存のものを使いますか？**」

**新規の場合**:
- Firebase Console (https://console.firebase.google.com) を開いてもらい、
  「プロジェクトを追加」→ 名前入力 → 続行 → アナリティクスは任意 → 作成
- 作成後、プロジェクトID（例: `my-tasks-12345`）を教えてもらう

**既存の場合**:
- `firebase projects:list` でリスト取得して、どれを使うか選んでもらう

### 3-3. Authentication を有効化（Google プロバイダ）

Firebase Console → 構築 → Authentication → 始める → Sign-in method →
**Google** を選んで有効化 → サポートメール選択 → 保存

### 3-4. Firestore Database を作成

Firebase Console → 構築 → Firestore Database → データベースを作成 →
**本番環境モード**（ルールはこのリポからデプロイするので）→
ロケーション選択（推奨: `asia-northeast1` 東京）→ 有効にする

### 3-5. Web アプリを登録

Firebase Console → プロジェクト設定 (歯車) → 全般タブ → 「マイアプリ」セクション →
Web アイコン（`</>`）→ ニックネーム入力 → アプリを登録 →
**firebaseConfig オブジェクトをコピー** してもらう

ユーザにこのオブジェクトを貼ってもらったら、`.env.local.example` をコピーして
`.env.local` を作り、各値を埋める：

```bash
cp .env.local.example .env.local
```

そして `Edit` ツールで `.env.local` の各 `NEXT_PUBLIC_FIREBASE_*` 行に値を入れる。

> ⚠️ `.env.local` は `.gitignore` 済み。コミットしないこと。

### 3-6. （オプション）Google Calendar 連携

カレンダーをサイドバーに表示したい場合のみ：
- Google Cloud Console → APIs & Services → Library → **Google Calendar API** を有効化
- `.env.local` に `NEXT_PUBLIC_GOOGLE_CALENDAR_ID=primary` を追加（または共有カレンダーID）

不要なら飛ばして OK。アプリは Calendar 未連携でも動く。

### 3-7. .firebaserc を生成

```bash
firebase use --add
```

で対話的にプロジェクトを選んでもらう（`!firebase use --add` でユーザが実行）。

---

## フェーズ 4: Firestore ルール / インデックスのデプロイ

```bash
firebase deploy --only firestore:rules,firestore:indexes
```

これでアプリ側の認証ガードが有効になる。デプロイ成功を確認してから次へ。

---

## フェーズ 5: MCP サーバのセットアップ

Claude（あなた自身）からタスクを読み書きするための部分。MCP を使わないなら
ここはスキップして「フェーズ6: 動作確認」へ。

### 5-1. サービスアカウント発行

Firebase Console → プロジェクト設定 → **サービスアカウント** タブ →
「新しい秘密鍵を生成」→ JSON ダウンロード →
**ファイル名を `serviceAccountKey.json` にして** `mcp-server/` 直下に置く。

> ⚠️ このファイルはリポの `.gitignore` 済み。絶対にコミットしない。

ユーザがダウンロード完了したら確認：

```bash
test -f mcp-server/serviceAccountKey.json && echo "ok" || echo "missing"
```

### 5-2. mcp-server の環境変数

```bash
cp mcp-server/.env.example mcp-server/.env
```

`mcp-server/.env` を編集して以下を埋める：
- `FIREBASE_PROJECT_ID=<プロジェクトID>`
- `GOOGLE_APPLICATION_CREDENTIALS=<このリポの絶対パス>/mcp-server/serviceAccountKey.json`

絶対パスは `pwd` で確認できる。

### 5-3. ビルド

```bash
cd mcp-server && npm run build && cd ..
```

`mcp-server/dist/index.js` ができてれば OK。

### 5-4. Claude に MCP サーバを登録

ユーザの環境を聞いて適切な手順を案内：

**Claude Code (CLI) を使ってる場合**:

```bash
claude mcp add task-manager \
  --env FIREBASE_PROJECT_ID=<projectId> \
  --env GOOGLE_APPLICATION_CREDENTIALS=<absolutePath>/mcp-server/serviceAccountKey.json \
  -- node <absolutePath>/mcp-server/dist/index.js
```

`<absolutePath>` は `pwd` の出力。`<projectId>` は Firebase プロジェクト ID。

**Claude Desktop アプリを使ってる場合**:

設定ファイルを開いてもらう（macOS）：
```
~/Library/Application Support/Claude/claude_desktop_config.json
```

以下を `mcpServers` に追加（既存があればマージ）：

```json
{
  "mcpServers": {
    "task-manager": {
      "command": "node",
      "args": ["<absolutePath>/mcp-server/dist/index.js"],
      "env": {
        "FIREBASE_PROJECT_ID": "<projectId>",
        "GOOGLE_APPLICATION_CREDENTIALS": "<absolutePath>/mcp-server/serviceAccountKey.json"
      }
    }
  }
}
```

編集後 Claude Desktop を再起動。

---

## フェーズ 6: 動作確認

### 6-1. アプリを起動

```bash
npm run dev
```

`http://localhost:3000` を開いて：
1. Google でログインできるか
2. タスクを追加できるか（Enter で追加、Tab で深く、Shift+Tab で戻る、丸クリックで状態切替）
3. リロードしても残ってるか（= Firestore 書き込み成功）

問題があれば DevTools コンソールと Firestore ルールを確認。

### 6-2. MCP の動作確認

Claude Desktop 再起動 or Claude Code 再ログイン後、新しい会話で：

> 「task-manager の `list_tasks` を呼んでみて」

ツールが発火して JSON が返ってくれば成功。

---

## トラブルシューティング

| 症状 | 原因と対処 |
|------|------|
| `Missing or insufficient permissions` | Firestore ルールがデプロイされてない / Auth 未ログイン |
| `auth/unauthorized-domain` | Firebase Console → Auth → Settings → 承認済みドメインに `localhost` を追加 |
| MCP ツールが見えない | Claude Desktop / Code を**完全に再起動**。`mcp-server/dist/index.js` の絶対パスが正しいか確認 |
| `FIREBASE_PROJECT_ID env var is required` | `mcp-server/.env` または Claude 設定の env 未設定 |
| Calendar が `forbidden` | Google Cloud Console で Calendar API を有効化 / OAuth スコープ未付与 |

---

## このプロジェクトの構成

```
.
├── src/                    # Next.js アプリ
│   ├── app/                # ルート（layout, page, archive, reports）
│   ├── components/         # TaskList, OutlinerItem, CalendarStrip, LoginScreen
│   ├── lib/                # firebase, auth, tasks, reports, calendar
│   └── types/              # Task, RecurringRule, CalendarEvent
├── mcp-server/             # MCP サーバ (stdio, Firebase Admin SDK)
│   ├── src/index.ts        # ツール定義（list_tasks, add_task, ...）
│   └── .env.example
├── firestore.rules         # 認証ユーザのみ読み書き可
├── firestore.indexes.json  # reports の (date, createdAt) 複合インデックス
├── firebase.json
├── .env.local.example
└── README.md
```

Firestore のコレクション設計：
- `tasks/{taskId}`: `Task` 型（src/types/task.ts 参照）
- `reports/{reportId}`: `Report` 型（src/lib/reports.ts 参照）

ルールは「ログイン済みユーザは全タスクを読み書き可」というシンプルな設計。
個人用なら十分。共有マルチユーザにする場合は `ownerId` フィールドを足して
`request.auth.uid == resource.data.ownerId` でガードしてください。

---

## やることが終わったら

ユーザに「セットアップ完了！次にやりたいことは？」と確認して締める。よくある次の一歩：

- カスタマイズ（UI の文言、カラー、新しい MCP ツール追加）
- デプロイ（`firebase deploy --only hosting` で Firebase Hosting に上げる）
- ALLOWED_EMAILS（src/lib/auth.ts:24）でアクセス制限
