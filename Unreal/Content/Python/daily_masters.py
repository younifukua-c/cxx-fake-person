"""Verify whole PBR sets before importing them into the isolated 8K library."""
import hashlib
import json
from pathlib import Path

from daily_space import STANDARD


CACHE = Path("E:/temp/Pineveil/VisualSystem/Sources/8k")
MANIFEST = Path(__file__).resolve().parents[3] / "docs/visual-8k-sources.json"
LIBRARY = "/Game/Pineveil/Daily/Masters8K"
MAPS = {"diff": "Diffuse", "nor_gl": "nor_gl", "rough": "Rough"}


def jpeg_size(file):
    """Read SOF directly, without decompressing a 64-megapixel texture."""
    def u16():
        return int.from_bytes(file.read(2), "big")

    if u16() != 0xffd8:
        raise ValueError("JPEG header missing")
    while file.read(1) == b"\xff":
        marker = file.read(1)
        while marker == b"\xff":
            marker = file.read(1)
        length = u16()
        if length < 2:
            break
        if marker in (b"\xc0", b"\xc1", b"\xc2"):
            file.read(1)
            height = u16()
            return u16(), height
        if marker == b"\xda":
            break
        file.seek(length-2, 1)
    raise ValueError("Missing JPEG dimensions")


def verify(file, entry):
    if file.stat().st_size != entry["size"]:
        raise ValueError("Incomplete master "+file.name)
    checksum = hashlib.md5(usedforsecurity=False)
    digest = hashlib.sha256()
    with file.open("rb") as source:
        if jpeg_size(source) != (8192, 8192):
            raise ValueError("Master dimensions differ from 8192 x 8192 "+file.name)
        source.seek(-2, 2)
        if source.read(2) != b"\xff\xd9":
            raise ValueError("Incomplete JPEG "+file.name)
        source.seek(0)
        for chunk in iter(lambda: source.read(1024*1024), b""):
            checksum.update(chunk)
            digest.update(chunk)
    if checksum.hexdigest() != entry["md5"]:
        raise ValueError("Master differs from the official source "+file.name)
    return digest.hexdigest()


def verified_sets(kinds, cache=CACHE):
    if not kinds or len(set(kinds)) != len(kinds) or not set(kinds) <= STANDARD["surfaces"].keys():
        raise ValueError("Expected unique surface names from daily_standard.json")
    entries = json.loads(MANIFEST.read_text(encoding="utf-8"))["official"]["textures"]
    catalog = {item["id"]: item["files_8k"] for item in entries}
    sources = {}
    for kind in kinds:
        scan = STANDARD["surfaces"][kind]["scan"]
        for channel, name in MAPS.items():
            file = cache / f"{scan}_{channel}_8k.jpg"
            entry = catalog[scan][name]
            if entry["url"].rsplit("/", 1)[-1] != file.name:
                raise ValueError("Unexpected master name "+file.name)
            sources[kind, channel] = file, verify(file, entry)
    return sources
