"""Real provider matrix, with synthetic speech only; no human-quality claim.

Exercises all 11 languages in both directions and writes non-secret evidence.
No database, account, real family content or production message mutation.
"""
import concurrent.futures
import json
import sys
import time
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'backend'))
from app.sarvam import SarvamPipeline, ProviderError
from app.audio import probe
from app.grounding import whitespace

FOLDER=ROOT/'.local/multilingual'
FOLDER.mkdir(parents=True,exist_ok=True)
SOURCE='Hello, I planted two roses today. Please ask me about the garden tomorrow.'


def verify(item):
    started=time.monotonic(); code=item['code']; provider=SarvamPipeline()
    result={'language':code,'sample':'Synthetic speech; not a real family message','human_quality_review':'pending'}
    try:
        translated=provider.translate(SOURCE,'en-IN',code)
        back=provider.translate(translated,code,'en-IN',stage='back_translate')
        assert back.strip()
        native=FOLDER/f'{code}.wav'; provider.speak(translated,native,code); assert probe(native)
        transcript=provider.transcribe(native,code)
        english=provider.translate(transcript,code,'en-IN')
        reply_back=provider.translate(english,'en-IN',code,stage='back_translate'); assert reply_back.strip()
        reply=FOLDER/f'{code}-reply.wav'; provider.speak(english,reply,'en-IN'); assert probe(reply)
        dates=provider.date_expressions(transcript)
        assert dates and all(q in transcript for q in dates), 'Expected grounded dates in the dated sample'
        topics=provider.topics(transcript,code,'en-IN')
        assert topics['topics'], 'Expected a garden topic from this sample'
        assert all(whitespace(t['source_quote']) in whitespace(transcript) for t in topics['topics'])
        result.update(status='passed', translation=True,back_translation=True,tts=True,stt=True,reply_translation=True,reply_back_translation=True,reply_tts=True,grounded_dates=True,grounded_topics=True,
            source_quote_count=len(topics['topics']),events=provider.events)
        # Local synthetic transcripts help diagnose app checks, never log secrets.
        (FOLDER/f'{code}.json').write_text(json.dumps({'transcript':transcript,'target_text':english,'back_translation':reply_back},ensure_ascii=False,indent=2),encoding='utf-8')
    except Exception as error:
        result.update(status='failed',error=error.__class__.__name__,stage=getattr(error,'stage',None),provider_status=getattr(error,'status',None),events=provider.events)
        if isinstance(error, AssertionError): result['failed_check']=str(error)
    result['elapsed_seconds']=round(time.monotonic()-started,2)
    print(f'{code}: {result["status"]}',flush=True)
    return result


if __name__=='__main__':
    items=json.loads((ROOT/'config/languages.json').read_text(encoding='utf-8'))
    if len(sys.argv)>1: items=[i for i in items if i['code'] in sys.argv[1:]]
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        results=list(pool.map(verify,items))
    output=ROOT/'docs/verification/multilingual-provider-results.json'
    previous=json.loads(output.read_text(encoding='utf-8')) if output.exists() else {'results':[]}
    merged={r['language']:r for r in previous['results']}; merged.update({r['language']:r for r in results})
    output.write_text(json.dumps({'scope':'Actual pinned Sarvam API calls; synthetic dated garden messages; audio files decoded locally. This is integration evidence, not native-speaker accuracy validation.','results':list(merged.values())},indent=2)+'\n',encoding='utf-8')
    if any(r['status']!='passed' for r in results): sys.exit(1)
