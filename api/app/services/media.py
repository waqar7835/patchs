"""Public pictures uploaded by the admin (product photos, logo, icon).

Every upload is decoded and written again, so only real pictures are stored and hidden data
(camera location and so on) is dropped.
"""

import io
import re
import uuid
from pathlib import Path
from typing import Literal

from fastapi import HTTPException
from PIL import Image, ImageOps, UnidentifiedImageError

from app.core.config import get_settings

Kind = Literal["product", "logo", "icon"]
MAX_BYTES = 10 * 1024 * 1024
MAX_PIXELS = 50_000_000
NAME_RE = re.compile(r"^[a-f0-9]{32}\.(png|webp)$")
URL_PREFIX = "/api/v1/media/"


def folder() -> Path:
    return Path(get_settings().upload_dir) / "public"


def save_image(data: bytes, kind: Kind) -> str:
    if len(data) > MAX_BYTES:
        raise HTTPException(status_code=413, detail="The picture is larger than 10 MB.")
    try:
        img = Image.open(io.BytesIO(data), formats=("PNG", "JPEG", "WEBP"))
        if img.width * img.height > MAX_PIXELS:
            raise HTTPException(status_code=422, detail="The picture has too many pixels. Use a smaller one.")
        img = ImageOps.exif_transpose(img).convert("RGBA")
    except (UnidentifiedImageError, OSError, ValueError, SyntaxError, Image.DecompressionBombError) as exc:
        raise HTTPException(status_code=422, detail="Upload a PNG, JPG or WebP picture.") from exc

    if kind != "product":
        # Drop the empty border, which makes a logo or browser icon look small. Ignore near-invisible pixels.
        box = img.getchannel("A").point(lambda a: 255 if a > 10 else 0).getbbox()
        if box:
            img = img.crop(box)

    if kind == "product":
        img.thumbnail((1200, 1200))
        ext, options = "webp", {"quality": 86}
    elif kind == "logo":  # PNG, because email programs do not all show WebP
        img.thumbnail((760, 330))
        ext, options = "png", {"optimize": True}
    else:
        img = ImageOps.pad(img, (512, 512), color=(0, 0, 0, 0))
        ext, options = "png", {"optimize": True}
    if img.getextrema()[3][0] == 255:  # no transparency used
        img = img.convert("RGB")

    folder().mkdir(parents=True, exist_ok=True)
    name = f"{uuid.uuid4().hex}.{ext}"
    img.save(folder() / name, **options)
    return URL_PREFIX + name


def find(name: str) -> Path:
    path = folder() / name
    if not NAME_RE.match(name) or not path.is_file():
        raise HTTPException(status_code=404, detail="Picture not found.")
    return path
