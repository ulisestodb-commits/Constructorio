"""Image transcoding helpers isolated from feature modules for PDF embedding."""

import base64
import io
import logging

from PIL import Image, ImageOps, UnidentifiedImageError

logger = logging.getLogger(__name__)


def encode_image_bytes_to_jpeg_data_url(
    raw_bytes: bytes | None,
    max_width: int = 1000,
    quality: int = 80,
) -> str | None:
    """Convert raw JPEG/PNG/WebP bytes into a resized base64 JPEG data URL for PDF rendering."""
    if not raw_bytes:
        return None
    try:
        with Image.open(io.BytesIO(raw_bytes)) as opened:
            img = ImageOps.exif_transpose(opened)
            if img.mode in ("RGBA", "LA", "P"):
                background = Image.new("RGB", img.size, (255, 255, 255))
                rgba = img.convert("RGBA")
                background.paste(rgba, mask=rgba.split()[-1])
                img = background
            elif img.mode != "RGB":
                img = img.convert("RGB")
            if img.width > max_width:
                ratio = max_width / float(img.width)
                img = img.resize((max_width, max(1, int(round(img.height * ratio)))))
            buf = io.BytesIO()
            img.save(buf, format="JPEG", quality=quality, optimize=True)
            encoded = base64.b64encode(buf.getvalue()).decode("ascii")
            return f"data:image/jpeg;base64,{encoded}"
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        logger.warning("Skipping invalid audit photo during report encoding: %s", exc)
        return None
