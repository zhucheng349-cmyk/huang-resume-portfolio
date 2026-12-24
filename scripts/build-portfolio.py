import hashlib
import json
import os
import re
import subprocess
import sys
from pathlib import Path

SOURCE_ROOT = Path(r"e:\BaiduNetdiskDownload\作品集")
PROJECT_ROOT = Path(__file__).resolve().parent.parent
POSTERS_DIR = PROJECT_ROOT / "public" / "posters"
DATA_DIR = PROJECT_ROOT / "data"
PORTFOLIO_JSON = DATA_DIR / "portfolio.json"

CATEGORY_META = {
    "酒店优惠券": {
        "id": "hotel-coupon",
        "name": "酒店优惠券",
        "en": "HOTEL DEALS",
        "tagline": "飞猪酒店推广 · 强钩子口播与高转化信息流",
        "accent": "#38BDF8",
        "order": 1,
    },
    "淘宝闪购外卖优惠": {
        "id": "taobao-flash",
        "name": "淘宝闪购外卖",
        "en": "TAOBAO FLASH",
        "tagline": "星图闪购与外卖大促 · 快节奏种草与利益点直击",
        "accent": "#F59E0B",
        "order": 2,
    },
    "美团综合": {
        "id": "meituan-all",
        "name": "美团综合",
        "en": "MEITUAN HUB",
        "tagline": "本地生活全场景 · 强痛点切入与优惠转化",
        "accent": "#FACC15",
        "order": 3,
    },
    "美团鲜花会场": {
        "id": "meituan-flower",
        "name": "美团鲜花会场",
        "en": "FLORAL EVENT",
        "tagline": "节点礼赠与鲜花大促 · 情绪氛围与高点击创意",
        "accent": "#FB7185",
        "order": 4,
    },
    "AI自然流": {
        "id": "ai-organic",
        "name": "AI 自然流",
        "en": "AI WORKFLOW",
        "tagline": "即梦 · Minimax H3 · 生成式 AI 实战工作流产出",
        "accent": "#818CF8",
        "order": 5,
    },
    "三角洲护航素材": {
        "id": "delta-force",
        "name": "三角洲护航素材",
        "en": "DELTA FORCE",
        "tagline": "硬核战术射击游戏 · 高燃卡点与买量起量素材",
        "accent": "#34D399",
        "order": 6,
    },
    "游戏动漫二创": {
        "id": "acg-edit",
        "name": "游戏动漫二创",
        "en": "ACG & VFX",
        "tagline": "AMV / MAD / VFX 精剪 · 节奏掌控与视效美学",
        "accent": "#C084FC",
        "order": 7,
    },
}


def fast_signature(path: Path) -> str:
    sz = path.stat().st_size
    h = hashlib.sha256()
    h.update(str(sz).encode())
    with path.open("rb") as fp:
        h.update(fp.read(65536))
        if sz > 65536:
            fp.seek(-65536, os.SEEK_END)
            h.update(fp.read(65536))
    return h.hexdigest()


def probe_video(path: Path) -> dict:
    cmd = [
        "ffprobe",
        "-v",
        "error",
        "-select_streams",
        "v:0",
        "-show_entries",
        "stream=width,height,r_frame_rate,codec_name:format=duration",
        "-of",
        "json",
        str(path),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    width, height, duration, codec = 1080, 1920, 0.0, "h264"
    if res.returncode == 0 and res.stdout.strip():
        try:
            data = json.loads(res.stdout)
            streams = data.get("streams") or []
            if streams:
                width = int(streams[0].get("width") or 1080)
                height = int(streams[0].get("height") or 1920)
                codec = streams[0].get("codec_name") or "h264"
            fmt = data.get("format") or {}
            duration = float(fmt.get("duration") or 0.0)
        except Exception:
            pass
    return {"width": width, "height": height, "duration": round(duration, 1), "codec": codec}


def extract_poster(video_path: Path, out_path: Path, duration: float) -> bool:
    if out_path.exists() and out_path.stat().st_size > 2000:
        return True
    # Choose a bright, non-black frame around 22% of duration (or 1.2s min)
    seek = max(0.8, min(duration * 0.22, 6.0)) if duration > 2.0 else 0.3
    cmd = [
        "ffmpeg",
        "-y",
        "-ss",
        f"{seek:.2f}",
        "-i",
        str(video_path),
        "-frames:v",
        "1",
        "-vf",
        "scale='if(gt(iw,ih),840,-2)':'if(gt(iw,ih),-2,840)'",
        "-q:v",
        "3",
        str(out_path),
    ]
    res = subprocess.run(cmd, capture_output=True)
    if res.returncode != 0 or not out_path.exists() or out_path.stat().st_size < 1000:
        # fallback at 0.2s
        cmd[3] = "0.2"
        subprocess.run(cmd, capture_output=True)
    return out_path.exists()


def clean_title(filename: str, category: str, rel_parts: tuple) -> tuple[str, str]:
    stem = Path(filename).stem
    # Remove trailing duplicate markers like (1), (2) if any
    stem_clean = re.sub(r"(_001)$", "", stem).strip()

    # Format structured hotel naming: 黄祝城_订房小妙招_2026.10.08_情侣开房...
    m = re.match(r"^黄祝城_([^_]+)_(\d{4}\.\d{2}\.\d{2})_(.+)$", stem_clean)
    if m:
        account, date_str, hook = m.groups()
        return hook.strip(), f"{account} · {date_str}"

    # Format star-map naming: 1月28日-星图闪购-黄祝城-1
    if "星图" in stem_clean:
        return stem_clean.replace("-黄祝城", ""), "星图精选素材"

    # Format ACG / VFX names nicely
    if category == "游戏动漫二创":
        title = re.sub(r"_denoise_chr2_rxl1$", "", stem_clean)
        title = re.sub(r"\(\d+\)$", "", title).strip()
        return title, "视效二创精剪"

    sub_label = rel_parts[1] if len(rel_parts) > 2 else ""
    return stem_clean, sub_label


def format_duration(sec: float) -> str:
    s = int(round(sec))
    m, s = divmod(s, 60)
    return f"{m:02d}:{s:02d}"


def main():
    POSTERS_DIR.mkdir(parents=True, exist_ok=True)
    DATA_DIR.mkdir(parents=True, exist_ok=True)

    # Collect all video files, preferring cleaner names (without "(1)") when deduplicating
    all_files = []
    for dp, _, fns in os.walk(SOURCE_ROOT):
        for fn in fns:
            if fn.lower().endswith((".mp4", ".mov", ".webm", ".mkv")):
                p = Path(dp) / fn
                all_files.append(p)

    # Sort so that names WITHOUT "(1)" come first
    all_files.sort(key=lambda p: (1 if "(1)" in p.stem else 0, str(p)))

    seen_sigs = {}
    unique_files = []
    skipped = 0
    for p in all_files:
        sig = fast_signature(p)
        if sig in seen_sigs:
            skipped += 1
            continue
        seen_sigs[sig] = p
        unique_files.append(p)

    # Now sort nicely by category order and filename
    def sort_key(p: Path):
        rel = p.relative_to(SOURCE_ROOT)
        cat = rel.parts[0]
        order = CATEGORY_META.get(cat, {}).get("order", 99)
        return (order, str(rel))

    unique_files.sort(key=sort_key)

    categories_map = {}
    items = []

    for idx, p in enumerate(unique_files, 1):
        rel = p.relative_to(SOURCE_ROOT)
        cat_name = rel.parts[0]
        meta = CATEGORY_META.get(
            cat_name,
            {
                "id": f"cat-{idx}",
                "name": cat_name,
                "en": cat_name.upper(),
                "tagline": "精选短视频作品",
                "accent": "#38BDF8",
                "order": 99,
            },
        )
        cat_id = meta["id"]
        if cat_id not in categories_map:
            categories_map[cat_id] = {**meta, "count": 0}
        categories_map[cat_id]["count"] += 1

        info = probe_video(p)
        poster_name = f"{cat_id}-{idx:03d}.jpg"
        poster_path = POSTERS_DIR / poster_name
        extract_poster(p, poster_path, info["duration"])

        title, subtitle = clean_title(p.name, cat_name, rel.parts)
        rel_posix = rel.as_posix()
        orientation = "landscape" if info["width"] > info["height"] else "portrait"
        size_mb = round(p.stat().st_size / (1024 * 1024), 1)

        items.append(
            {
                "id": f"work-{idx:03d}",
                "index": idx,
                "categoryId": cat_id,
                "categoryName": meta["name"],
                "title": title,
                "subtitle": subtitle,
                "filename": p.name,
                "relPath": rel_posix,
                "poster": f"/posters/{poster_name}",
                "width": info["width"],
                "height": info["height"],
                "orientation": orientation,
                "duration": info["duration"],
                "durationLabel": format_duration(info["duration"]),
                "sizeMB": size_mb,
                "codec": info["codec"],
            }
        )

    categories = sorted(categories_map.values(), key=lambda c: c["order"])
    payload = {
        "sourceRoot": str(SOURCE_ROOT),
        "totalVideos": len(items),
        "duplicatesSkipped": skipped,
        "categories": categories,
        "items": items,
    }

    PORTFOLIO_JSON.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Done! Processed {len(items)} unique videos ({skipped} duplicates skipped).")
    for c in categories:
        print(f"  - {c['name']} ({c['id']}): {c['count']} items")


if __name__ == "__main__":
    main()
