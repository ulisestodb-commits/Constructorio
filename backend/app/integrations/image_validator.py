"""Magic-byte and Pillow image verification isolated from feature modules."""

import io
from collections.abc import Callable

from PIL import Image, UnidentifiedImageError

ALLOWED_IMAGE_FORMATS: dict[str, tuple[str, str]] = {
    "JPEG": ("jpg", "image/jpeg"),
    "PNG": ("png", "image/png"),
    "WEBP": ("webp", "image/webp"),
}
ALLOWED_MIME_TYPES: frozenset[str] = frozenset(mime for _, mime in ALLOWED_IMAGE_FORMATS.values())

_MAGIC_SIGNATURES: tuple[tuple[str, Callable[[bytes], bool]], ...] = (
    ("JPEG", lambda data: data.startswith(b"\xff\xd8\xff")),
    ("PNG", lambda data: data.startswith(b"\x89PNG\r\n\x1a\n")),
    ("WEBP", lambda data: len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP"),
)


def detect_image_magic_format(data: bytes) -> str | None:
    """Detect real image format from leading magic bytes for JPEG, PNG, and WebP."""
    for fmt, matcher in _MAGIC_SIGNATURES:
        if matcher(data):
            return fmt
    return None


def verify_image_bytes(
    image_bytes: bytes, content_type: str | None, max_bytes: int
) -> tuple[str, str]:
    """Validate upload size, MIME header, magic bytes, and Pillow structure."""
    declared_mime = (content_type or "").split(";")[0].strip().lower()
    if declared_mime and declared_mime not in ALLOWED_MIME_TYPES:
        raise ValueError("Tipo MIME no soportado. Usá JPEG, PNG o WebP.")
    if not image_bytes:
        raise ValueError("El archivo de imagen está vacío.")
    if len(image_bytes) > max_bytes:
        raise OverflowError("La imagen supera el máximo de 5 MB.")
    magic_format = detect_image_magic_format(image_bytes)
    if magic_format is None:
        raise ValueError("El archivo no es una imagen válida. Solo se permiten JPEG, PNG o WebP.")
    try:
        with Image.open(io.BytesIO(image_bytes)) as img:
            detected_format = (img.format or "").upper()
            img.verify()
    except (UnidentifiedImageError, Image.DecompressionBombError, OSError, ValueError) as exc:
        raise ValueError(
            "El archivo de imagen está corrupto o no es soportado. Usá JPEG, PNG o WebP."
        ) from exc
    if detected_format != magic_format or detected_format not in ALLOWED_IMAGE_FORMATS:
        raise ValueError("Formato de imagen no permitido. Solo se permiten JPEG, PNG o WebP.")
    return ALLOWED_IMAGE_FORMATS[detected_format]
