import json
import shutil
import subprocess
import time
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent
SOURCE_ROOT = Path(r"e:\BaiduNetdiskDownload\作品集")
PUBLIC_DIR = PROJECT_ROOT / "public"
DATA_DIR = PROJECT_ROOT / "data"
UPLOADS_DIR = PROJECT_ROOT / "uploads" / "campaigns"
DIST_DIR = PROJECT_ROOT / "dist"
DIST_VIDEOS_DIR = DIST_DIR / "videos"
DIST_DATA_DIR = DIST_DIR / "data"
DIST_UPLOADS_DIR = DIST_DIR / "uploads" / "campaigns"


def compress_video(src: Path, dst: Path, width: int, height: int, duration: float) -> bool:
    if dst.exists() and dst.stat().st_size > 20000:
        return True

    # Ensure every single video stays well under 18 MB while keeping crisp 720p quality
    dur = max(1.0, float(duration or 30.0))
    # Target ~1.05 Mbps default, capped so file < 16 MB
    max_total_kbps = int((16.0 * 8192) / dur)
    audio_kbps = 96
    target_v_kbps = max(450, min(1050, max_total_kbps - audio_kbps))
    max_v_kbps = int(target_v_kbps * 1.35)
    buf_kbps = max_v_kbps * 2

    if height > width:
        vf = "scale='min(720,iw)':-2:flags=lanczos"
    else:
        vf = "scale=-2:'min(720,ih)':flags=lanczos"

    # Try NVIDIA NVENC first (fast hardware encode), fallback to libx264 if needed
    nvenc_cmd = [
        "ffmpeg",
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-i",
        str(src),
        "-vf",
        vf,
        "-r",
        "30",
        "-c:v",
        "h264_nvenc",
        "-preset",
        "p5",
        "-rc",
        "vbr",
        "-cq",
        "28",
        "-b:v",
        f"{target_v_kbps}k",
        "-maxrate",
        f"{max_v_kbps}k",
        "-bufsize",
        f"{buf_kbps}k",
        "-profile:v",
        "main",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-b:a",
        f"{audio_kbps}k",
        "-ac",
        "2",
        "-movflags",
        "+faststart",
        str(dst),
    ]
    res = subprocess.run(nvenc_cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if res.returncode == 0 and dst.exists() and dst.stat().st_size > 20000:
        return True

    # Fallback: libx264 software encode
    x264_cmd = [
        "ffmpeg",
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-i",
        str(src),
        "-vf",
        vf,
        "-r",
        "30",
        "-c:v",
        "libx264",
        "-preset",
        "medium",
        "-crf",
        "26",
        "-maxrate",
        f"{max_v_kbps}k",
        "-bufsize",
        f"{buf_kbps}k",
        "-profile:v",
        "main",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-b:a",
        f"{audio_kbps}k",
        "-ac",
        "2",
        "-movflags",
        "+faststart",
        str(dst),
    ]
    res2 = subprocess.run(x264_cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if res2.returncode != 0:
        print(f"  [ERROR] Failed to encode {src.name}: {res2.stderr.strip()[:200]}")
        return False
    return dst.exists() and dst.stat().st_size > 20000


def sync_static_assets():
    DIST_DIR.mkdir(parents=True, exist_ok=True)
    DIST_VIDEOS_DIR.mkdir(parents=True, exist_ok=True)
    DIST_DATA_DIR.mkdir(parents=True, exist_ok=True)
    DIST_UPLOADS_DIR.mkdir(parents=True, exist_ok=True)

    # Copy public/ files into dist/
    for item in PUBLIC_DIR.iterdir():
        dst = DIST_DIR / item.name
        if item.is_dir():
            if dst.exists():
                shutil.rmtree(dst)
            shutil.copytree(item, dst)
        else:
            shutil.copy2(item, dst)

    # Sync campaigns.json & uploaded campaign images into dist/
    campaigns_src = DATA_DIR / "campaigns.json"
    if campaigns_src.exists():
        raw = json.loads(campaigns_src.read_text(encoding="utf-8"))
        items = raw.get("items", [])
        # Normalize imageUrl to static relative path in dist
        for it in items:
            if isinstance(it.get("imageUrl"), str) and it["imageUrl"].startswith("/uploads/"):
                it["imageUrl"] = "." + it["imageUrl"]
        (DIST_DATA_DIR / "campaigns.json").write_text(
            json.dumps({"items": items}, ensure_ascii=False, indent=2), encoding="utf-8"
        )
    else:
        (DIST_DATA_DIR / "campaigns.json").write_text('{"items": []}\n', encoding="utf-8")

    # Sync uploaded images
    for old in DIST_UPLOADS_DIR.glob("*"):
        if old.is_file():
            old.unlink()
    if UPLOADS_DIR.exists():
        for img in UPLOADS_DIR.iterdir():
            if img.is_file():
                shutil.copy2(img, DIST_UPLOADS_DIR / img.name)


def main():
    t0 = time.time()
    sync_static_assets()

    manifest = json.loads((DATA_DIR / "portfolio.json").read_text(encoding="utf-8"))
    items = manifest.get("items", [])

    total_orig_mb = 0.0
    total_comp_mb = 0.0
    max_file_mb = 0.0
    dist_items = []

    print(f"Compressing {len(items)} portfolio videos (serially, 720p H.264 faststart)...", flush=True)
    for i, item in enumerate(items, 1):
        src_path = SOURCE_ROOT / Path(item["relPath"])
        out_name = f"{item['id']}.mp4"
        dst_path = DIST_VIDEOS_DIR / out_name

        ok = compress_video(src_path, dst_path, item["width"], item["height"], item["duration"])
        if not ok:
            raise RuntimeError(f"Compression failed for {src_path}")

        orig_mb = float(item["sizeMB"])
        comp_mb = round(dst_path.stat().st_size / (1024 * 1024), 2)
        total_orig_mb += orig_mb
        total_comp_mb += comp_mb
        max_file_mb = max(max_file_mb, comp_mb)

        dist_item = dict(item)
        dist_item["poster"] = "." + item["poster"] if item["poster"].startswith("/") else item["poster"]
        dist_item["videoUrl"] = f"./videos/{out_name}"
        dist_item["sizeMB"] = comp_mb
        dist_items.append(dist_item)

        if i % 10 == 0 or i == len(items):
            print(
                f"  [{i:02d}/{len(items)}] {out_name}: {orig_mb:.1f} MB -> {comp_mb:.2f} MB (elapsed {time.time() - t0:.1f}s)",
                flush=True,
            )

    dist_manifest = dict(manifest)
    dist_manifest.pop("sourceRoot", None)
    dist_manifest["items"] = dist_items
    (DIST_DATA_DIR / "portfolio.json").write_text(
        json.dumps(dist_manifest, ensure_ascii=False, indent=2), encoding="utf-8"
    )

    ratio = (1 - total_comp_mb / max(1.0, total_orig_mb)) * 100
    print(f"\nDONE in {time.time() - t0:.1f}s!")
    print(f"Original total:   {total_orig_mb:.1f} MB")
    print(f"Compressed total: {total_comp_mb:.1f} MB (saved {ratio:.1f}%)")
    print(f"Largest video:    {max_file_mb:.2f} MB")
    print(f"Output directory: {DIST_DIR}")


if __name__ == "__main__":
    main()
