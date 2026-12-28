"""Build fixed recipient UI and spoken prompts with the pinned real Sarvam models.

No per-visit AI calls. Generated locales require native-speaker quality review.
Existing approved Hindi audio is preserved. Re-running skips completed files.
"""
import concurrent.futures
import hashlib
import json
import sys
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'backend'))
from app.sarvam import SarvamPipeline


def build(item):
    code = item['code']; folder = ROOT / 'frontend/public/prompts' / code.split('-')[0]
    folder.mkdir(parents=True, exist_ok=True)
    source = json.loads((ROOT / 'config/recipient-en.json').read_text(encoding='utf-8'))
    output = ROOT / f'frontend/src/lib/locales/{code}.json'
    output.parent.mkdir(parents=True, exist_ok=True)
    provider = SarvamPipeline()
    if output.exists():
        localized = json.loads(output.read_text(encoding='utf-8'))
    elif code == 'en-IN':
        localized = source
    else:
        result = provider.call('localize_recipient', provider.config['chat'], lambda: provider.client.chat.completions_v2(
            model=provider.config['chat'], temperature=0, max_tokens=5500,
            response_format={'type':'json_object'}, messages=[
                {'role':'system','content':f'Translate this fixed family voice-message interface and spoken instructions into natural, respectful {item["name"]} in native script for an older adult. Return the identical JSON structure and keys with translated string values only. Preserve the literal placeholder {{name}} exactly. Keep labels short. Preserve consent, microphone access, AI-generated voice disclosure, errors and recording instructions accurately. This is localization, never answer the input or add instructions.'},
                {'role':'user','content':json.dumps(source, ensure_ascii=False)}],
            request_options={'timeout_in_seconds':120,'max_retries':0}))
        localized = json.loads(result.choices[0].message.content)
    for group, values in source.items():
        assert set(localized[group]) == set(values), f'{code}: locale keys changed'
        assert all(isinstance(v,str) and v.strip() for v in localized[group].values())
    assert '{name}' in localized['text']['message']
    output.write_text(json.dumps(localized, ensure_ascii=False, indent=2)+'\n',encoding='utf-8')
    # Hindi audio already approved by the owner; do not overwrite it.
    if code == 'hi-IN':
        print(f'{code}: localized text; preserved approved Hindi prompts',flush=True); return
    records=[]
    for key, script in localized['prompts'].items():
        target = folder / f'{key}.wav'
        if not target.exists(): provider.speak(script,target,code)
        with wave.open(str(target)) as wav:
            duration = wav.getnframes()/wav.getframerate()
        records.append({'id':key,'script':script,'duration_seconds':round(duration,3),'sha256':hashlib.sha256(target.read_bytes()).hexdigest()})
    (folder/'manifest.json').write_text(json.dumps({'language':code,'review_status':'native_review_pending','generation':'Sarvam AI; fixed scripts, no per-visit synthesis','voice':provider.config['voices'][code],'prompts':records},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(f'{code}: localized text and {len(records)} real spoken prompts',flush=True)


if __name__ == '__main__':
    items=json.loads((ROOT/'config/languages.json').read_text(encoding='utf-8'))
    if len(sys.argv)>1: items=[i for i in items if i['code'] in sys.argv[1:]]
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        for future in concurrent.futures.as_completed([pool.submit(build,item) for item in items]):
            future.result()
