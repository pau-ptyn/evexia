"""Makes an uploaded photo small, upright and free of private data. Works in memory only."""
import io
from threading import Lock

import pillow_heif
from PIL import Image, ImageOps

from app.errors import ApiError

pillow_heif.register_heif_opener()

MAX_BYTES = 8 * 1024 * 1024
MAX_SIDE = 1280
MAX_PIXELS_JPEG = 50_000_000  # JPEG can be opened at a smaller size, so it needs less memory
MAX_PIXELS = 25_000_000
_one_at_a_time = Lock()  # large photos need a lot of memory and the free server has little


def too_big() -> ApiError:
    return ApiError(413, "photo_too_big", "This photo is too large. Please choose one under 8 MB.")


def not_a_photo() -> ApiError:
    return ApiError(422, "not_a_photo", "We could not open this photo. Please choose a JPEG, PNG, WebP or HEIC photo.")


def clean(data: bytes) -> bytes:
    """A new upright JPEG, at most 1280 px, with no location or other hidden data."""
    if len(data) > MAX_BYTES:
        raise too_big()
    try:
        with _one_at_a_time, Image.open(io.BytesIO(data), formats=("JPEG", "PNG", "WEBP", "HEIF")) as im:
            # Some phone JPEGs are reported as MPO.
            if im.width * im.height > (MAX_PIXELS_JPEG if im.format in ("JPEG", "MPO") else MAX_PIXELS):
                raise too_big()
            im.thumbnail((MAX_SIDE, MAX_SIDE))
            small = ImageOps.exif_transpose(im).convert("RGB")
        small.info.clear()  # Pillow would copy a JPEG comment
        out = io.BytesIO()
        small.save(out, "JPEG", quality=85)
        return out.getvalue()
    except ApiError:
        raise
    except Image.DecompressionBombError:
        raise too_big() from None
    except Exception:  # noqa: BLE001 - a broken file can fail in many ways inside the image libraries
        raise not_a_photo() from None
