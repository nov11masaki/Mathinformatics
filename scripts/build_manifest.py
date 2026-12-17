#!/usr/bin/env python3
"""
materials/ 配下の授業資料を自動スキャンし、data/manifest.json を生成するスクリプト。
PDF・PowerPoint・HTMLシミュレーション・GeoGebra/外部リンク（links.json / meta.json / .url / .webloc）
など幅広い教材形式に対応します。Python 3.9+ 標準ライブラリのみで動作します。
"""

from __future__ import annotations

import configparser
import json
import plistlib
import re
import subprocess
import unicodedata
from datetime import datetime, timezone, timedelta
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import quote, urlparse

ROOT_DIR = Path(__file__).resolve().parent.parent
MATERIALS_DIR = ROOT_DIR / "materials"
OUTPUT_PATH = ROOT_DIR / "data" / "manifest.json"

JST = timezone(timedelta(hours=9))

SUBJECT_IDS = [
    "math-j1",
    "math-j2",
    "math-j3",
    "math-1",
    "math-a",
    "math-2",
    "math-b",
    "math-3",
    "math-c",
    "calc",
    "info-1",
]

EXTENSION_TYPE_MAP = {
    ".pdf": "pdf",
    ".pptx": "slide",
    ".ppt": "slide",
    ".ppsx": "slide",
    ".key": "slide",
    ".odp": "slide",
    ".html": "simulation",
    ".htm": "simulation",
    ".docx": "doc",
    ".doc": "doc",
    ".odt": "doc",
    ".rtf": "doc",
    ".txt": "doc",
    ".md": "doc",
    ".xlsx": "sheet",
    ".xls": "sheet",
    ".csv": "sheet",
    ".tsv": "sheet",
    ".ods": "sheet",
    ".png": "image",
    ".jpg": "image",
    ".jpeg": "image",
    ".webp": "image",
    ".gif": "image",
    ".svg": "image",
    ".py": "code",
    ".ipynb": "code",
    ".js": "code",
    ".ts": "code",
    ".json": "code",
    ".sql": "code",
    ".c": "code",
    ".cpp": "code",
    ".java": "code",
    ".ggb": "geogebra",
    ".zip": "archive",
    ".tar": "archive",
    ".gz": "archive",
    ".7z": "archive",
}

IGNORED_FILENAMES = {
    "meta.json",
    "links.json",
    "thumbs.db",
    "desktop.ini",
}

UNIT_PREFIX_RE = re.compile(r"^(\d+)[_\-\.\s　]+(.+)$")
NAT_SORT_RE = re.compile(r"(\d+)")

SIMULATION_HOST_HINTS = (
    "phet.colorado.edu",
    "desmos.com",
    "scratch.mit.edu",
    "pythontutor.com",
    "colab.research.google.com",
)


def normalize_nfc(text: str) -> str:
    """macOS の NFD 日本語ファイル名を NFC に正規化する。"""
    return unicodedata.normalize("NFC", text)


def natural_sort_key(text: str) -> List[Any]:
    normalized = normalize_nfc(text).lower()
    return [int(part) if part.isdigit() else part for part in NAT_SORT_RE.split(normalized)]


def is_ignored(name: str) -> bool:
    if name.startswith(".") or name.startswith("_"):
        return True
    if name.lower() in IGNORED_FILENAMES:
        return True
    return False


def parse_unit_dir_name(dir_name: str) -> Tuple[str, str]:
    normalized = normalize_nfc(dir_name)
    match = UNIT_PREFIX_RE.match(normalized)
    if match:
        return match.group(1), match.group(2).strip()
    return "", normalized


def detect_file_type(path: Path) -> str:
    return EXTENSION_TYPE_MAP.get(path.suffix.lower(), "other")


def detect_link_type(url: str, title: str = "", explicit_type: Optional[str] = None) -> str:
    if explicit_type:
        return explicit_type
    host = (urlparse(url).hostname or "").lower()
    if "geogebra.org" in host:
        return "geogebra"
    if any(hint in host for hint in SIMULATION_HOST_HINTS):
        return "simulation"
    lower_title = title.lower()
    if "geogebra" in lower_title or "ジオジェブラ" in title:
        return "geogebra"
    if "シミュ" in title or "シュミ" in title or "simulation" in lower_title:
        return "simulation"
    return "link"


def format_size(num_bytes: int) -> str:
    if num_bytes < 1024:
        return f"{num_bytes} B"
    if num_bytes < 1024 * 1024:
        return f"{num_bytes / 1024:.1f} KB"
    return f"{num_bytes / (1024 * 1024):.1f} MB"


def get_git_updated_at(rel_path: str) -> Optional[str]:
    """Git の最終コミット日時（ISO 8601）を取得する。"""
    try:
        result = subprocess.run(
            ["git", "log", "-1", "--format=%cI", "--", rel_path],
            cwd=ROOT_DIR,
            capture_output=True,
            text=True,
            timeout=5,
            check=False,
        )
        if result.returncode == 0:
            value = result.stdout.strip()
            if value:
                return value
    except (OSError, subprocess.SubprocessError):
        pass
    return None


def get_file_updated_at(file_path: Path) -> str:
    rel_path = file_path.relative_to(ROOT_DIR).as_posix()
    git_date = get_git_updated_at(rel_path)
    if git_date:
        return git_date
    mtime = file_path.stat().st_mtime
    return datetime.fromtimestamp(mtime, tz=JST).isoformat(timespec="seconds")


def extract_shortcut_url(file_path: Path) -> Optional[str]:
    """Windows の .url または macOS の .webloc から URL を抽出する。"""
    ext = file_path.suffix.lower()
    if ext == ".url":
        try:
            parser = configparser.ConfigParser(interpolation=None)
            parser.read(file_path, encoding="utf-8-sig")
            if parser.has_option("InternetShortcut", "URL"):
                return parser.get("InternetShortcut", "URL").strip()
        except Exception:
            try:
                text = file_path.read_text(encoding="utf-8", errors="ignore")
                for line in text.splitlines():
                    if line.strip().upper().startswith("URL="):
                        return line.split("=", 1)[1].strip()
            except OSError:
                return None
    elif ext == ".webloc":
        try:
            with file_path.open("rb") as fp:
                plist = plistlib.load(fp)
            url = plist.get("URL")
            if isinstance(url, str) and url.strip():
                return url.strip()
        except Exception:
            return None
    return None


def load_subject_meta(subject_dir: Path) -> Dict[str, Any]:
    meta_path = subject_dir / "meta.json"
    if not meta_path.is_file():
        return {"files": {}, "links": []}
    try:
        raw = json.loads(meta_path.read_text(encoding="utf-8"))
        if not isinstance(raw, dict):
            return {"files": {}, "links": []}
        files_meta = raw.get("files", {})
        links_meta = raw.get("links", [])
        normalized_files = {}
        if isinstance(files_meta, dict):
            for key, val in files_meta.items():
                if isinstance(val, dict):
                    normalized_files[normalize_nfc(key)] = val
        return {
            "files": normalized_files,
            "links": links_meta if isinstance(links_meta, list) else [],
        }
    except (OSError, json.JSONDecodeError) as exc:
        print(f"[WARN] meta.json の読み込みに失敗しました ({meta_path}): {exc}")
        return {"files": {}, "links": []}


def load_links_json_files(subject_dir: Path) -> List[Tuple[str, str, Dict[str, Any]]]:
    """科目フォルダ直下および各単元フォルダ内の links.json をすべて収集する。"""
    collected: List[Tuple[str, str, Dict[str, Any]]] = []
    for links_file in sorted(subject_dir.rglob("links.json"), key=lambda p: natural_sort_key(p.as_posix())):
        rel_parts = links_file.relative_to(subject_dir).parts
        if any(part.startswith(".") or part.startswith("_") for part in rel_parts[:-1]):
            continue
        default_unit = normalize_nfc(rel_parts[0]) if len(rel_parts) >= 2 else ""
        file_updated = get_file_updated_at(links_file)
        try:
            raw = json.loads(links_file.read_text(encoding="utf-8"))
            entries = raw if isinstance(raw, list) else raw.get("links", []) if isinstance(raw, dict) else []
            for entry in entries:
                if isinstance(entry, dict):
                    collected.append((default_unit, file_updated, entry))
        except (OSError, json.JSONDecodeError) as exc:
            print(f"[WARN] links.json の読み込みに失敗しました ({links_file}): {exc}")
    return collected


def to_encoded_relative_url(file_path: Path) -> str:
    """GitHub Pages の相対パス URL を生成する（日本語やスペースをURLエンコード）。"""
    rel_parts = file_path.relative_to(ROOT_DIR).parts
    encoded = "/".join(quote(part, safe="-_.~") for part in rel_parts)
    return f"./{encoded}"


def ensure_unit(units_map: Dict[str, Dict[str, Any]], unit_id: str) -> Dict[str, Any]:
    if unit_id not in units_map:
        if unit_id == "_general":
            units_map[unit_id] = {
                "id": "_general",
                "code": "",
                "name": "全般・その他",
                "count": 0,
            }
        else:
            code, unit_name = parse_unit_dir_name(unit_id)
            units_map[unit_id] = {
                "id": unit_id,
                "code": code,
                "name": unit_name,
                "count": 0,
            }
    return units_map[unit_id]


def scan_subject(subject_id: str) -> Dict[str, Any]:
    subject_dir = MATERIALS_DIR / subject_id
    subject_dir.mkdir(parents=True, exist_ok=True)
    meta = load_subject_meta(subject_dir)
    files_meta: Dict[str, Dict[str, Any]] = meta["files"]
    links_meta: List[Dict[str, Any]] = meta["links"]

    units_map: Dict[str, Dict[str, Any]] = {}
    items: List[Dict[str, Any]] = []

    # 1. サブディレクトリ（単元フォルダ）を先に収集
    subdirs = [
        p for p in subject_dir.iterdir()
        if p.is_dir() and not is_ignored(p.name)
    ]
    subdirs.sort(key=lambda p: natural_sort_key(p.name))

    for subdir in subdirs:
        ensure_unit(units_map, normalize_nfc(subdir.name))

    # 2. 全ファイルを再帰的に収集
    all_files: List[Path] = []
    for path in subject_dir.rglob("*"):
        if not path.is_file():
            continue
        rel_parts = path.relative_to(subject_dir).parts
        if any(is_ignored(part) for part in rel_parts):
            continue
        all_files.append(path)

    all_files.sort(key=lambda p: [natural_sort_key(part) for part in p.relative_to(subject_dir).parts])

    for file_path in all_files:
        rel_to_subject = file_path.relative_to(subject_dir)
        parts = rel_to_subject.parts
        rel_key = normalize_nfc(rel_to_subject.as_posix())
        override = files_meta.get(rel_key, {})

        if len(parts) == 1:
            unit_id = "_general"
            subfolder = ""
        else:
            unit_id = normalize_nfc(parts[0])
            subfolder = normalize_nfc("/".join(parts[1:-1])) if len(parts) > 2 else ""

        unit_obj = ensure_unit(units_map, unit_id)
        updated_at = override.get("updatedAt") or get_file_updated_at(file_path)
        default_title = normalize_nfc(file_path.stem)
        title = str(override.get("title") or default_title)
        description = str(override.get("description") or "")
        tags = override.get("tags") if isinstance(override.get("tags"), list) else []
        tags = [str(t) for t in tags if str(t).strip()]

        # .url / .webloc ショートカットファイルは外部リンクとして登録
        shortcut_url = extract_shortcut_url(file_path)
        if shortcut_url:
            link_type = detect_link_type(shortcut_url, title, override.get("type"))
            unit_obj["count"] += 1
            items.append(
                {
                    "id": f"{subject_id}/{rel_key}",
                    "subjectId": subject_id,
                    "unitId": unit_id,
                    "unitName": unit_obj["name"],
                    "subfolder": subfolder,
                    "title": title,
                    "fileName": "",
                    "ext": link_type,
                    "type": link_type,
                    "url": shortcut_url,
                    "isExternal": True,
                    "sizeBytes": 0,
                    "sizeLabel": "GeoGebra" if link_type == "geogebra" else "外部リンク",
                    "updatedAt": updated_at,
                    "description": description,
                    "tags": tags,
                }
            )
            continue

        file_type = override.get("type") or detect_file_type(file_path)
        size_bytes = file_path.stat().st_size
        unit_obj["count"] += 1

        items.append(
            {
                "id": f"{subject_id}/{rel_key}",
                "subjectId": subject_id,
                "unitId": unit_id,
                "unitName": unit_obj["name"],
                "subfolder": subfolder,
                "title": title,
                "fileName": normalize_nfc(file_path.name),
                "ext": file_path.suffix.lower().lstrip("."),
                "type": file_type,
                "url": to_encoded_relative_url(file_path),
                "isExternal": False,
                "sizeBytes": size_bytes,
                "sizeLabel": format_size(size_bytes),
                "updatedAt": updated_at,
                "description": description,
                "tags": tags,
            }
        )

    # 3. links.json（単元フォルダ内・科目直下）および meta.json の外部リンクをマージ
    combined_links: List[Tuple[str, str, Dict[str, Any]]] = []
    combined_links.extend(load_links_json_files(subject_dir))
    meta_file = subject_dir / "meta.json"
    meta_updated = get_file_updated_at(meta_file) if meta_file.is_file() else datetime.now(tz=JST).date().isoformat()
    for link in links_meta:
        if isinstance(link, dict):
            combined_links.append(("", meta_updated, link))

    for idx, (default_unit, fallback_date, link) in enumerate(combined_links):
        url = str(link.get("url") or "").strip()
        title = str(link.get("title") or "").strip()
        if not url or not title:
            continue
        raw_unit = normalize_nfc(str(link.get("unit") or default_unit).strip())
        unit_id = raw_unit if raw_unit else "_general"
        unit_obj = ensure_unit(units_map, unit_id)
        unit_obj["count"] += 1

        link_type = detect_link_type(url, title, link.get("type"))
        tags = link.get("tags") if isinstance(link.get("tags"), list) else []
        tags = [str(t) for t in tags if str(t).strip()]
        updated_at = str(link.get("updatedAt") or fallback_date)

        items.append(
            {
                "id": f"{subject_id}/link-{idx + 1}",
                "subjectId": subject_id,
                "unitId": unit_id,
                "unitName": unit_obj["name"],
                "subfolder": "",
                "title": title,
                "fileName": "",
                "ext": link_type,
                "type": link_type,
                "url": url,
                "isExternal": True,
                "sizeBytes": 0,
                "sizeLabel": "GeoGebra" if link_type == "geogebra" else "シミュレーション" if link_type == "simulation" else "外部リンク",
                "updatedAt": updated_at,
                "description": str(link.get("description") or ""),
                "tags": tags,
            }
        )

    # 単元リストの並び順（_general を末尾へ、他は自然順）
    units_list = sorted(
        units_map.values(),
        key=lambda u: (1 if u["id"] == "_general" else 0, natural_sort_key(u["id"])),
    )

    latest_updated_at = max((item["updatedAt"] for item in items), default=None)

    return {
        "id": subject_id,
        "materialCount": len(items),
        "unitCount": len([u for u in units_list if u["id"] != "_general"]),
        "latestUpdatedAt": latest_updated_at,
        "units": units_list,
        "items": items,
    }


def build_manifest() -> Dict[str, Any]:
    subjects: Dict[str, Dict[str, Any]] = {}
    all_items: List[Dict[str, Any]] = []

    for subject_id in SUBJECT_IDS:
        subject_data = scan_subject(subject_id)
        subjects[subject_id] = subject_data
        all_items.extend(subject_data["items"])

    recent_items = sorted(
        all_items,
        key=lambda item: item.get("updatedAt") or "",
        reverse=True,
    )[:12]

    return {
        "generatedAt": datetime.now(tz=JST).isoformat(timespec="seconds"),
        "totalMaterials": len(all_items),
        "subjects": subjects,
        "recentItems": recent_items,
    }


def main() -> None:
    manifest = build_manifest()
    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_PATH.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(
        f"manifest.json を生成しました: 全 {manifest['totalMaterials']} 件 "
        f"({OUTPUT_PATH.relative_to(ROOT_DIR)})"
    )


if __name__ == "__main__":
    main()
