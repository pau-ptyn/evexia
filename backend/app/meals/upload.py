"""Reads a photo upload in memory. FastAPI's own form reader writes files over 1 MB to disk."""
from fastapi import Request
from starlette.datastructures import UploadFile
from starlette.formparsers import MultiPartException, MultiPartParser

from app.ai.photo import MAX_BYTES, not_a_photo, too_big
from app.ai.reader import MAX_HINT
from app.errors import ApiError

MAX_BODY = MAX_BYTES + 64 * 1024  # room for the hint and the form's own text


class MemoryParser(MultiPartParser):
    spool_max_size = MAX_BODY + 1


async def photo_form(request: Request) -> tuple[bytes, str | None]:
    async def limited():
        size = 0
        async for chunk in request.stream():
            size += len(chunk)
            if size > MAX_BODY:
                raise too_big()
            yield chunk

    if not request.headers.get("content-type", "").startswith("multipart/form-data"):
        raise not_a_photo()
    try:
        form = await MemoryParser(request.headers, limited(), max_files=1, max_fields=5).parse()
    except MultiPartException:
        raise not_a_photo() from None
    try:
        photo, hint = form.get("photo"), form.get("hint")
        if not isinstance(photo, UploadFile):
            raise not_a_photo()
        if isinstance(hint, str) and len(hint) > MAX_HINT:
            raise ApiError(422, "hint_too_long", f"Please keep the hint under {MAX_HINT} letters.")
        return await photo.read(), hint if isinstance(hint, str) else None
    finally:
        await form.close()
