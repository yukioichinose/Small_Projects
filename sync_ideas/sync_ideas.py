#!/usr/bin/env python3
"""
sync_ideas.py - チャットで浮かんだアイデアをObsidianに自動連携するツール

Usage:
    python sync_ideas.py "アイデアのタイトル" "アイデアの内容" [--tags tag1,tag2] [--category カテゴリ]
    python sync_ideas.py --sync  # ローカルideasをObsidian Vaultに同期
    python sync_ideas.py --list  # 保存済みアイデア一覧
"""

import argparse
import os
import shutil
import sys
from datetime import datetime
from pathlib import Path

import yaml

SCRIPT_DIR = Path(__file__).resolve().parent
CONFIG_PATH = SCRIPT_DIR / "config.yaml"
IDEAS_DIR = SCRIPT_DIR / "ideas"


def load_config() -> dict:
    """設定ファイルを読み込む"""
    if not CONFIG_PATH.exists():
        print(f"設定ファイルが見つかりません: {CONFIG_PATH}")
        print("config.yaml.example を config.yaml にコピーして編集してください。")
        sys.exit(1)

    with open(CONFIG_PATH, encoding="utf-8") as f:
        return yaml.safe_load(f)


def generate_filename(title: str) -> str:
    """タイトルからファイル名を生成する"""
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    # ファイル名に使えない文字を置換
    safe_title = "".join(c if c.isalnum() or c in "_- " else "_" for c in title)
    safe_title = safe_title.strip().replace(" ", "_")[:50]
    return f"{timestamp}_{safe_title}.md"


def create_idea_markdown(title: str, body: str, tags: list[str], category: str, source: str = "claude-code") -> str:
    """ObsidianCompatibleなMarkdownを生成する"""
    now = datetime.now()

    # YAML frontmatter (Obsidian対応)
    frontmatter_tags = "\n".join(f"  - {tag}" for tag in tags) if tags else "  - inbox"
    frontmatter = f"""---
title: "{title}"
created: {now.strftime("%Y-%m-%d %H:%M:%S")}
category: {category}
source: {source}
tags:
{frontmatter_tags}
---"""

    # 本文
    content = f"""{frontmatter}

# {title}

{body}

---
*Captured from {source} on {now.strftime("%Y-%m-%d %H:%M")}*
"""
    return content


def save_idea(title: str, body: str, tags: list[str], category: str, source: str = "claude-code") -> Path:
    """アイデアをローカルに保存する"""
    IDEAS_DIR.mkdir(parents=True, exist_ok=True)

    filename = generate_filename(title)
    filepath = IDEAS_DIR / filename

    content = create_idea_markdown(title, body, tags, category, source)
    filepath.write_text(content, encoding="utf-8")

    print(f"アイデアを保存しました: {filepath}")
    return filepath


def sync_to_obsidian(config: dict) -> None:
    """ローカルのアイデアをObsidian Vaultに同期する"""
    vault_path = Path(config.get("obsidian_vault_path", "")).expanduser()
    subfolder = config.get("obsidian_subfolder", "Ideas/Claude")
    sync_mode = config.get("sync_mode", "copy")

    if not vault_path.exists():
        print(f"Obsidian Vault が見つかりません: {vault_path}")
        print("config.yaml の obsidian_vault_path を確認してください。")
        return

    target_dir = vault_path / subfolder
    target_dir.mkdir(parents=True, exist_ok=True)

    if not IDEAS_DIR.exists():
        print("同期するアイデアがありません。")
        return

    synced = 0
    for idea_file in IDEAS_DIR.glob("*.md"):
        target_file = target_dir / idea_file.name

        if target_file.exists():
            # 既に同期済みならスキップ
            continue

        if sync_mode == "symlink":
            target_file.symlink_to(idea_file.resolve())
        else:
            shutil.copy2(idea_file, target_file)

        synced += 1
        print(f"  同期: {idea_file.name}")

    if synced == 0:
        print("新しいアイデアはありません（全て同期済み）。")
    else:
        print(f"{synced} 件のアイデアを Obsidian に同期しました → {target_dir}")


def list_ideas() -> None:
    """保存済みアイデアの一覧を表示する"""
    if not IDEAS_DIR.exists():
        print("保存済みアイデアはありません。")
        return

    files = sorted(IDEAS_DIR.glob("*.md"))
    if not files:
        print("保存済みアイデアはありません。")
        return

    print(f"保存済みアイデア ({len(files)} 件):")
    print("-" * 60)
    for f in files:
        # frontmatterからタイトルを取得
        content = f.read_text(encoding="utf-8")
        title = f.stem
        for line in content.splitlines():
            if line.startswith("title:"):
                title = line.split(":", 1)[1].strip().strip('"')
                break
        print(f"  {f.name}")
        print(f"    → {title}")
    print("-" * 60)


def main():
    parser = argparse.ArgumentParser(description="チャットのアイデアをObsidianに同期するツール")
    parser.add_argument("title", nargs="?", help="アイデアのタイトル")
    parser.add_argument("body", nargs="?", default="", help="アイデアの本文")
    parser.add_argument("--tags", default="", help="カンマ区切りのタグ (例: --tags idea,claude,project)")
    parser.add_argument("--category", default="inbox", help="カテゴリ (default: inbox)")
    parser.add_argument("--source", default="claude-code", help="ソース名 (default: claude-code)")
    parser.add_argument("--sync", action="store_true", help="Obsidian Vault に同期")
    parser.add_argument("--list", action="store_true", help="保存済みアイデア一覧")

    args = parser.parse_args()

    if args.list:
        list_ideas()
        return

    if args.sync:
        config = load_config()
        sync_to_obsidian(config)
        return

    if not args.title:
        parser.print_help()
        sys.exit(1)

    tags = [t.strip() for t in args.tags.split(",") if t.strip()] if args.tags else []

    # アイデアを保存
    filepath = save_idea(args.title, args.body, tags, args.category, args.source)

    # 自動同期が有効なら同期も実行
    try:
        config = load_config()
        if config.get("auto_sync", False):
            print("\n自動同期を実行中...")
            sync_to_obsidian(config)
    except SystemExit:
        print("\n(自動同期はスキップ: config.yaml が未設定)")


if __name__ == "__main__":
    main()
