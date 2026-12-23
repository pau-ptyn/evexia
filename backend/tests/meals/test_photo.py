import io

import pytest
from PIL import Image

from app.ai import photo
from app.errors import ApiError


def picture(size=(2000, 1000), kind="JPEG", **save):
    """Left half red, right half blue."""
    im = Image.new("RGB", size, "blue")
    im.paste("red", (0, 0, size[0] // 2, size[1]))
    out = io.BytesIO()
    im.save(out, kind, **save)
    return out.getvalue()


def turned(kind):
    exif = Image.Exif()
    exif[0x0112] = 6  # turn 90 degrees clockwise to view
    exif[0x010F] = "PhoneMaker"
    exif.get_ifd(0x8825)[1] = "N"
    return picture(kind=kind, exif=exif.tobytes())


@pytest.mark.parametrize("kind", ["JPEG", "HEIF", "PNG", "WEBP"])
def test_small_upright_and_no_private_data(kind):
    out = photo.clean(turned(kind))
    im = Image.open(io.BytesIO(out))
    assert im.format == "JPEG" and im.size == (640, 1280)
    assert im.getpixel((320, 100))[0] > 200 and im.getpixel((320, 1180))[2] > 200
    assert not im.getexif() and "exif" not in im.info and b"PhoneMaker" not in out


def test_jpeg_comment_is_removed():
    assert b"my home" not in photo.clean(picture(comment=b"my home"))


def test_small_photo_is_not_enlarged():
    assert Image.open(io.BytesIO(photo.clean(picture((300, 200))))).size == (300, 200)


@pytest.mark.parametrize("data", [b"", b"hello", b"%PDF-1.4", picture()[:3000], picture((9, 9), "GIF")])
def test_not_a_photo(data):
    with pytest.raises(ApiError) as e:
        photo.clean(data)
    assert (e.value.status, e.value.code) == (422, "not_a_photo")


def test_over_8_mb():
    with pytest.raises(ApiError) as e:
        photo.clean(b"x" * (photo.MAX_BYTES + 1))
    assert (e.value.status, e.value.code) == (413, "photo_too_big")


@pytest.mark.parametrize("size", [(6000, 6000), (15000, 15000)])
def test_small_file_that_opens_very_large(size):
    out = io.BytesIO()
    Image.new("1", size).save(out, "PNG")
    assert len(out.getvalue()) < 100_000
    with pytest.raises(ApiError) as e:
        photo.clean(out.getvalue())
    assert e.value.code == "photo_too_big"
