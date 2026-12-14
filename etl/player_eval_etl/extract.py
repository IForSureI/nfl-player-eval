"""Download nflverse release files and keep a manifest of when and where each was pulled."""

from __future__ import annotations

import hashlib
import json
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

MANIFEST = "manifest.json"


def load_manifest(data_dir: Path) -> dict:
    path = data_dir / MANIFEST
    return json.loads(path.read_text()) if path.exists() else {}


def download_all(urls: dict[str, str], data_dir: Path, refresh: bool = False) -> dict:
    """Download each file unless it is already cached. Returns the manifest."""
    data_dir.mkdir(parents=True, exist_ok=True)
    manifest = load_manifest(data_dir)
    for name, url in urls.items():
        target = data_dir / name
        if target.exists() and name in manifest and not refresh:
            continue
        print(f"downloading {url}")
        tmp = target.with_suffix(target.suffix + ".part")
        with urllib.request.urlopen(url, timeout=120) as resp, open(tmp, "wb") as out:
            while chunk := resp.read(1 << 20):
                out.write(chunk)
        tmp.replace(target)
        manifest[name] = {
            "url": url,
            "pulled_at_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "bytes": target.stat().st_size,
            "sha256": hashlib.sha256(target.read_bytes()).hexdigest(),
        }
        (data_dir / MANIFEST).write_text(json.dumps(manifest, indent=2))
    return manifest
