"""Local text and photo message helpers. No translation provider is invoked."""
from app.errors import AppError

MAX_PHOTO_BYTES = 5 * 1024 * 1024


def photo_type(data: bytes) -> str:
    if len(data) > MAX_PHOTO_BYTES:
        raise AppError('UPLOAD_TOO_LARGE', 'Choose a photo under 5 MB.', 413)
    if data.startswith(b'\xff\xd8\xff'):
        return 'image/jpeg'
    if data.startswith(b'\x89PNG\r\n\x1a\n'):
        return 'image/png'
    if data.startswith(b'RIFF') and data[8:12] == b'WEBP':
        return 'image/webp'
    raise AppError('VALIDATION_ERROR', 'Choose a JPEG, PNG or WebP photo.', 415)
