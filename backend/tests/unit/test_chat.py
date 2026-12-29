from types import SimpleNamespace
from uuid import uuid4

import pytest
from pydantic import ValidationError

from app import family_routes
from app.chat import MAX_PHOTO_BYTES, photo_type
from app.errors import AppError
from app.schemas import CardTextReply, ChatInput


@pytest.mark.parametrize(('data', 'mime'), [
    (bytes.fromhex('ffd8ff00'), 'image/jpeg'),
    (bytes.fromhex('89504e470d0a1a0a'), 'image/png'),
    (b'RIFF1234WEBP', 'image/webp'),
])
def test_photo_formats(data, mime):
    assert photo_type(data) == mime


@pytest.mark.parametrize('data', [b'', b'<svg/>', b'not a photo'])
def test_unsupported_photo(data):
    with pytest.raises(AppError):
        photo_type(data)


def test_photo_size_limit():
    with pytest.raises(AppError):
        photo_type(bytes.fromhex('ffd8ff') + b'0' * MAX_PHOTO_BYTES)


def test_text_limits_and_trimming():
    assert ChatInput(family_member_id=uuid4(), text='  hello  ').text == 'hello'
    assert CardTextReply(text='  hello  ').text == 'hello'
    for value in [' ', 'a' * 2001]:
        with pytest.raises(ValidationError):
            CardTextReply(text=value)


def test_recipient_card_returns_photo_and_caption(monkeypatch):
    card_id, message_id, asset_id = uuid4(), uuid4(), uuid4()
    card = SimpleNamespace(id=card_id, sender_name='Family')
    message = SimpleNamespace(payload={'kind': 'photo', 'target_language': 'hi-IN',
        'text': 'Hello', 'original_asset_id': str(asset_id)}, id=message_id)
    monkeypatch.setattr(family_routes, 'valid_card', lambda *args: (card, message))
    result = family_routes.read_card('token', None)
    assert result['kind'] == 'photo'
    assert result['text'] == 'Hello'
    assert result['original_asset_id'] == str(asset_id)
