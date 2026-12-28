"""The intersection supported by our pinned STT, translation and TTS models."""
import json
from pathlib import Path
from typing import Literal

Language = Literal['en-IN', 'hi-IN', 'bn-IN', 'gu-IN', 'kn-IN', 'ml-IN', 'mr-IN', 'od-IN', 'pa-IN', 'ta-IN', 'te-IN']
LANGUAGES = json.loads((Path(__file__).resolve().parents[2] / 'config/languages.json').read_text(encoding='utf-8'))


def outbound_languages(source: str, recipient: str) -> dict:
    return {'source_language': source, 'target_language': recipient,
            'back_translation_language': 'en-IN' if source == 'auto' else source}


def reply_languages(parent: dict) -> dict:
    # Freeze the language pair of this card, even if the contact changes later.
    return {'source_language': parent['target_language'],
            'target_language': parent['back_translation_language'],
            'back_translation_language': parent['target_language']}
