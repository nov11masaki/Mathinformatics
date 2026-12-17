# Axiom — 数学・情報 授業資料ポータル

中学数学（中1〜中3）・高校数学（数学Ⅰ・A・Ⅱ・B・Ⅲ・C）・計算問題集・情報Ⅰの計 11 科目の授業資料（PDF・PowerPoint・HTMLシミュレーション・GeoGebraリンク等）を整理・配布するための GitHub Pages 対応ポータルサイトです。

ローカルでのビルド環境構築は不要で、**ブラウザ上の管理者ページ（`admin.html`）** または **GitHub リポジトリの該当フォルダ** から資料を追加するだけで、GitHub Actions が自動的に一覧データを更新し公開します。

---

## 科目フォルダ構成（計 11 科目）

`materials/` 配下に 11 科目分のフォルダと単元フォルダを用意しています。単元フォルダは必要に応じて追加・変更できます。

| カテゴリ | 科目名 | フォルダパス |
| :--- | :--- | :--- |
| 中学数学 | 中1数学 | `materials/math-j1/` |
| 中学数学 | 中2数学 | `materials/math-j2/` |
| 中学数学 | 中3数学 | `materials/math-j3/` |
| 高校数学 | 数学Ⅰ | `materials/math-1/` |
| 高校数学 | 数学A | `materials/math-a/` |
| 高校数学 | 数学Ⅱ | `materials/math-2/` |
| 高校数学 | 数学B | `materials/math-b/` |
| 高校数学 | 数学Ⅲ | `materials/math-3/` |
| 高校数学 | 数学C | `materials/math-c/` |
| 演習 | 計算問題集 | `materials/calc/` |
| 情報 | 情報Ⅰ | `materials/info-1/` |

---

## 管理者ページ（ブラウザ上から資料を追加・管理）

ヘッダー右上の歯車アイコン、またはフッターの「管理者ページ」（`./admin.html`）から、管理者権限で直接資料をアップロード・追加・削除できます。

### 事前準備：管理者用 GitHub トークン（Fine-grained PAT）の作成
1. GitHub にログインし、**Settings → Developer settings → Personal access tokens → Fine-grained tokens** を開きます。
2. **Generate new token** をクリックし、以下を設定して作成します：
   - **Repository access**：`Only select repositories` → このリポジトリのみ選択
   - **Repository permissions → Contents**：`Read and write`（書き込み権限）
3. 発行されたトークン（`github_pat_...`）を管理者ページのログイン欄に入力します。

### 管理者ページでできること
- **ファイルアップロード**：科目・単元（または新規単元）を選んで、PDF・PowerPoint・Word・Excel・HTMLシミュレーション・画像・プログラム等をドラッグ＆ドロップで直接追加（説明文・タグ・表示タイトル設定にも対応）
- **GeoGebra・シミュレーション・外部リンク追加**：科目・単元を選んで URL を入力するだけで該当単元の `links.json` へ自動追記
- **配置済み資料の管理・削除**：リポジトリ上の最新ファイルを確認し、不要な資料を削除

> 追加・削除すると GitHub Actions が自動起動し、約 30 秒〜1 分で公開サイトへ反映されます。

---

## Git / GitHub Web UI から直接追加する方法

### 1. PDF・PowerPoint・プリント・画像・HTMLシミュレーション等
該当する科目・単元フォルダにファイルをそのまま配置します。

- 例：`materials/math-j1/03_方程式/01_一次方程式プリント.pdf`
- 例：`materials/math-1/03_二次関数/01_二次関数スライド.pptx`
- 例：`materials/info-1/03_コンピュータとプログラミング/sort_demo.html`
- 単元フォルダに入れず科目フォルダ直下に置いた資料は「全般・その他」に自動分類されます。
- 単元フォルダは `01_単元名` のように先頭に番号を付けると、その順番で並びます。

**自動認識される主な形式**
- **PDF**：`.pdf`（画面内モーダルプレビュー・別タブ・保存に対応）
- **スライド (PPT)**：`.pptx`, `.ppt`, `.ppsx`, `.key`, `.odp`
- **シミュレーション**：`.html`, `.htm`（画面内モーダルで動作可能）
- **プリント・文書**：`.docx`, `.doc`, `.txt`, `.md` 等
- **表計算・データ**：`.xlsx`, `.xls`, `.csv`, `.tsv` 等
- **画像**：`.png`, `.jpg`, `.jpeg`, `.webp`, `.svg`（モーダルプレビュー対応）
- **プログラム**：`.py`, `.ipynb`, `.js`, `.json`, `.sql` 等
- **圧縮ファイル**：`.zip`, `.7z`, `.tar`, `.gz`

> `.` や `_` で始まるファイル・フォルダ（`.gitkeep` や `_下書き` 等）は一覧から自動的に除外されます。

### 2. GeoGebra・外部シミュレーション等のリンクを追加する
単元フォルダに `links.json` を置くか、macOS の `.webloc` / Windows の `.url` ショートカットファイルをそのまま置きます。

例：`materials/math-1/03_二次関数/links.json`
```json
[
  {
    "title": "二次関数のグラフと平行移動（GeoGebra）",
    "url": "https://www.geogebra.org/m/xxxxxxxx",
    "description": "スライダーを動かして頂点の移動を確認できます。",
    "tags": ["GeoGebra", "グラフ"]
  }
]
```
- `geogebra.org` の URL は自動的に **GeoGebra** バッジになり、`https://www.geogebra.org/m/...` 形式の教材はモーダル内での埋め込み表示にも対応します。

---

## アクセスパスワード保護について

- どのページを開いた場合も、最初にアクセスパスワード入力画面が表示されます（初期パスワード：`meigaku`）。
- 一度解除すると **最大 24 時間** は開いたまま閲覧できます（期限が切れると自動で再ロックされます）。
- 共用PCでは「24時間ログイン状態を保持する」のチェックを外すか、閲覧後にヘッダー右上の鍵アイコン（ロック）をクリックしてください。
- パスワードを変更する場合は、新しいパスワードの SHA-256 ハッシュを計算し、`assets/js/auth.js` の `EXPECTED_HASH` を差し替えてください。

```bash
python3 -c 'import hashlib; print(hashlib.sha256(b"新しいパスワード").hexdigest())'
```

> **セキュリティ上の注意**：GitHub Pages は静的ホスティングのため、サイトパスワードはブラウザ側の簡易アクセス制限として動作します。個人情報や機密性の高い試験問題原本などは配置しない運用を推奨します。

---

## GitHub Pages の公開設定

1. このフォルダを GitHub リポジトリにプッシュします（デフォルトブランチ：`main`）。
2. GitHub リポジトリ画面の **Settings → Pages** を開きます。
3. **Build and deployment → Source** で **GitHub Actions** を選択します。
4. `main` ブランチへプッシュすると、`.github/workflows/deploy.yml` が自動実行され、`data/manifest.json` の生成と GitHub Pages への公開が完了します。

---

## ローカルでの動作確認

```bash
# 1. 資料一覧（data/manifest.json）を最新化
python3 scripts/build_manifest.py

# 2. ローカルサーバーを起動
python3 -m http.server 8000
```

ブラウザで `http://localhost:8000/` を開いて確認できます。
