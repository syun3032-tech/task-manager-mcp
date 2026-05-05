# Task Manager + MCP

アウトライナー風のシンプルなタスク管理アプリと、ClaudeがあなたのタスクをFirestoreから直接読み書きできる **MCP サーバ** がセットになっています。

- **Web アプリ** (Next.js + Firebase): キーボード操作中心のアウトライナーUI、繰り返しタスク、自動アーカイブ、Googleカレンダー表示、レポート機能
- **MCP サーバ**: Claude Desktop / Claude Code から `list_tasks` / `add_task` / `complete_task` / `save_report` などのツールを呼べる

## クイックスタート

このリポは **Claude Code に伴走させてセットアップする前提** で書かれています。手元にClaude Codeがあるなら一番早い方法は：

```bash
git clone <this-repo>
cd task-manager-mcp
claude
```

そして Claude に「セットアップして」と言ってください。`CLAUDE.md` を読んで、Firebaseプロジェクト作成 → 環境変数 → ルールデプロイ → MCP登録までを対話で進めてくれます。

手で全部やりたい人は [`CLAUDE.md`](./CLAUDE.md) の手順をそのまま辿ればOKです（Claude Code 向けに書いてあるけど人間が読んでも問題ない）。

## 必要なもの

- Node.js 20+
- Firebase アカウント（無料枠で十分）
- Google Cloud Console の操作権限（OAuth Client ID 作成のため、Firebase Auth + Calendar連携するなら）
- 任意: Claude Desktop または Claude Code（MCPを使うなら）

## ライセンス

MIT — see [`LICENSE`](./LICENSE)
