# sync_ideas - チャットのアイデアをObsidianに同期

## 概要

Claude Codeのチャット中に浮かんだアイデアを、Obsidian Vaultに自動保存・同期するツール。

## 使い方

### Claude Code セッション中にアイデアを保存

チャット中にアイデアが浮かんだら、以下のコマンドで保存:

```bash
python sync_ideas/sync_ideas.py "アイデアのタイトル" "詳細な内容をここに書く"
```

タグやカテゴリを付けて保存:

```bash
python sync_ideas/sync_ideas.py "REST APIの設計改善" "エンドポイントを統一して..." --tags "api,refactor" --category "project"
```

### 一覧表示

```bash
python sync_ideas/sync_ideas.py --list
```

### Obsidian Vaultへ同期

```bash
python sync_ideas/sync_ideas.py --sync
```

## セットアップ

1. `pip install pyyaml`
2. `cp sync_ideas/config.yaml.example sync_ideas/config.yaml`
3. `config.yaml` の `obsidian_vault_path` を自分のVaultパスに変更
4. `auto_sync: true` にすると保存時に自動同期

## Claude Code Hookとして使う

`.claude/settings.json` に以下を追加すると、セッション中にアイデアを簡単に保存できます:

```json
{
  "hooks": {
    "on_tool_use": [
      {
        "command": "echo 'sync_ideas available: python sync_ideas/sync_ideas.py \"title\" \"body\"'"
      }
    ]
  }
}
```

## ファイル構成

```
sync_ideas/
├── sync_ideas.py       # メインスクリプト
├── config.yaml         # 設定ファイル（gitignore対象）
├── config.yaml.example # 設定テンプレート
├── ideas/              # アイデア保存先（Obsidian互換Markdown）
│   └── *.md
└── CLAUDE.md           # この説明書
```
