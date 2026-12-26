"use client";
import { useCallback, useEffect, useRef, useState } from 'react';
import { Copy, ExternalLink, Mic, Pause, Play, RefreshCw, Send, Square, X } from 'lucide-react';
import { cardRequest, CardError } from '@/lib/card-api';
import { useRecorder } from '@/hooks/useRecorder';
import type { Job } from '@/lib/types';

type CardDocument = { card_id: string; sender_name: string; original_asset_id: string; translated_asset_id: string; is_seed: boolean };
type Step = 'ready' | 'playing' | 'reply' | 'preparing' | 'recording' | 'review' | 'sending' | 'sent';
const TOKEN_KEY = 'baatcheet.cardToken';
export default function RecipientCard() {
  const recorder = useRecorder();
  const [token, setToken] = useState('');
  const [card, setCard] = useState<CardDocument | null>(null);
  const [initialized, setInitialized] = useState(false);
  const [persisted, setPersisted] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [error, setError] = useState('');
  const [step, setStep] = useState<Step>('ready');
  const [paused, setPaused] = useState(false);
  const [consent, setConsent] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [jobId, setJobId] = useState('');
  const [failedJob, setFailedJob] = useState('');
  const audio = useRef<HTMLAudioElement | null>(null);
  const playReject = useRef<(() => void) | null>(null);
  const generation = useRef(0);
  const uploadKey = useRef('');
  const uploading = useRef(false);
  const objectUrls = useRef(new Set<string>());
  const fullLink = token && typeof window !== 'undefined' ? `${window.location.origin}/card#${token}` : '';

  const stopAudio = useCallback(() => {
    generation.current++; audio.current?.pause();
    if (audio.current) { audio.current.removeAttribute('src'); audio.current.load(); }
    playReject.current?.(); playReject.current = null;
    objectUrls.current.forEach(url => URL.revokeObjectURL(url)); objectUrls.current.clear();
  }, []);
  const clearAccess = useCallback(() => {
    stopAudio(); recorder.reset(); setToken(''); setCard(null); setUnavailable(true);
    try { sessionStorage.removeItem(TOKEN_KEY); sessionStorage.removeItem('baatcheet.cardReplyJob'); } catch { /* No persistent token exists when storage is blocked. */ }
    history.replaceState(null, '', '/card');
  }, [recorder.reset, stopAudio]);
  function handleError(e: unknown) {
    if (e instanceof CardError && ['CARD_EXPIRED', 'CARD_REVOKED', 'CARD_INVALID'].includes(e.code)) { clearAccess(); return; }
    setError(e instanceof CardError ? e.message : 'कनेक्शन या आवाज़ जाँचकर दोबारा कोशिश करें।');
  }
  useEffect(() => {
    function initialize() {
      stopAudio(); recorder.reset(); setStep('ready'); setError(''); setFeedback(''); setConsent(false); setUnavailable(false); setCard(null); setJobId(''); setFailedJob('');
      let value = window.location.hash.slice(1);
      try { if (value) sessionStorage.setItem(TOKEN_KEY, value); else value = sessionStorage.getItem(TOKEN_KEY) || ''; setPersisted(true); }
      catch { setPersisted(false); }
      setToken(value); setInitialized(true); if (!value) setUnavailable(true);
    }
    initialize(); window.addEventListener('hashchange', initialize);
    return () => { window.removeEventListener('hashchange', initialize); stopAudio(); };
  }, [recorder.reset, stopAudio]);
  // This runs after the full-token handoff/copy controls have been rendered.
  useEffect(() => { if (token && persisted && document.getElementById('card-handoff')) history.replaceState(null, '', '/card'); }, [token, persisted]);
  useEffect(() => {
    if (!token) return;
    let active = true;
    cardRequest<CardDocument>(token, '/api/card').then(value => { if (!active) return; setCard(value);
      try { const saved = JSON.parse(sessionStorage.getItem('baatcheet.cardReplyJob') || 'null'); if (saved?.cardId === value.card_id) { setJobId(saved.jobId); setStep('sent'); } } catch { /* Reply recovery is optional when storage is unavailable. */ }
    }).catch(e => { if (active) handleError(e); });
    return () => { active = false; };
  // Access errors clear the capability, never copy it into an error message.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);
  useEffect(() => {
    if (!token || !jobId) return;
    let active = true; let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try { const job = await cardRequest<Job>(token, `/api/jobs/${jobId}`); if (!active) return;
        if (job.state === 'failed') { setFailedJob(job.id); setJobId(''); setError('संदेश मिल गया है, लेकिन अनुवाद पूरा नहीं हुआ। दोबारा कोशिश करें।'); }
        else if (job.state === 'succeeded') { setJobId(''); setFeedback('आपका जवाब पहुँच गया।'); try { sessionStorage.removeItem('baatcheet.cardReplyJob'); } catch {} }
        else timer = setTimeout(poll, 2500);
      } catch (e) { if (active) { handleError(e); timer = setTimeout(poll, 5000); } }
    }
    void poll(); return () => { active = false; clearTimeout(timer); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, jobId]);
  useEffect(() => {
    if (recorder.recording && step === 'recording') {
      setStep('review'); const run = generation.current; const url = recorder.recording.url;
      void (async () => { await clip('/prompts/hi/recording_stop.wav'); if (run !== generation.current) return; await clip(url); if (run === generation.current) await clip('/prompts/hi/review.wav'); })().catch(() => {});
    }
  // Spoken instructions finish before the next clip; sending cancels this sequence.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recorder.recording, step]);
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => { if (recorder.recording && step !== 'sent') { event.preventDefault(); event.returnValue = ''; } };
    window.addEventListener('beforeunload', warn); return () => window.removeEventListener('beforeunload', warn);
  }, [recorder.recording, step]);
  async function clip(url: string) {
    const element = audio.current;
    if (!element) throw new Error('Audio unavailable');
    await new Promise<void>((resolve, reject) => {
      playReject.current = () => reject(new Error('Playback stopped'));
      element.onended = () => { playReject.current = null; resolve(); };
      element.onerror = () => { playReject.current = null; reject(new Error('Audio failed')); };
      element.src = url; void element.play().catch(reject);
    });
  }
  async function playMessage(which: 'both' | 'original' | 'translation' = 'both') {
    if (!card) return;
    stopAudio(); const run = generation.current; setStep('playing'); setPaused(false); setError('');
    try {
      const playAsset = async (asset: string) => { const url = await cardRequest<string>(token, `/api/media/${asset}`); objectUrls.current.add(url); if (run !== generation.current) { URL.revokeObjectURL(url); return; } await clip(url); };
      await cardRequest(token, '/api/card');
      if (run !== generation.current) return;
      if (which === 'both') await clip('/prompts/hi/listen.wav');
      if (run !== generation.current) return;
      if (which !== 'translation') await playAsset(card.original_asset_id);
      if (run !== generation.current) return;
      if (which !== 'original') { await clip('/prompts/hi/ai_translation.wav'); if (run === generation.current) await playAsset(card.translated_asset_id); }
      if (run !== generation.current) return;
      setStep('reply');
    } catch (e) { if (run === generation.current) { handleError(e); setStep('ready'); } }
  }
  async function startReply() {
    if (!consent) return;
    stopAudio(); const run = generation.current; setStep('preparing'); setError('');
    try { await cardRequest(token, '/api/card'); if (run !== generation.current) return; await clip('/prompts/hi/recording_start.wav'); if (run !== generation.current) return;
      await recorder.start(); setStep('recording'); uploadKey.current = crypto.randomUUID();
    } catch (e) { if (run === generation.current) { handleError(e); setStep('reply'); } }
  }
  async function send() {
    if (!recorder.recording || uploading.current) return;
    uploading.current = true; stopAudio(); setStep('sending'); setError('');
    const recording = recorder.recording;
    const form = new FormData(); const ext = recording.blob.type.includes('mp4') ? 'mp4' : recording.blob.type.includes('ogg') ? 'ogg' : 'webm';
    form.append('audio', recording.blob, `reply.${ext}`);
    form.append('metadata', JSON.stringify({ recorded_at: recording.recordedAt, recording_timezone: recording.timezone, consent: true }));
    try { const result = await cardRequest<{job_id: string}>(token, '/api/card/replies', { method: 'POST', body: form }, uploadKey.current || (uploadKey.current = crypto.randomUUID()));
      setJobId(result.job_id); setStep('sent'); recorder.reset();
      try { sessionStorage.setItem('baatcheet.cardReplyJob', JSON.stringify({ cardId: card?.card_id, jobId: result.job_id })); } catch {}
      void clip('/prompts/hi/send.wav').catch(() => {});
    } catch (e) { handleError(e); setStep('review'); } finally { uploading.current = false; }
  }
  return <main className="recipient-shell" lang="hi"><div className="recipient-brand">BaatCheet<span>.</span></div><audio ref={audio} controls={step === "playing"} aria-label="संदेश की आवाज़"/>
    {!initialized ? <p role="status">एक पल…</p> : unavailable ? <section className="recipient-card"><h1>यह लिंक उपलब्ध नहीं है।</h1><p>अपने परिवार से नया लिंक माँगें।</p></section> : <section className="recipient-card">
      <div id="card-handoff" className="recipient-handoff"><a href={fullLink} target="_blank" rel="noreferrer"><ExternalLink size={15}/> ब्राउज़र में खोलें</a><button onClick={() => { void navigator.clipboard?.writeText(fullLink).then(() => setFeedback('लिंक कॉपी हो गया।')).catch(() => setFeedback('नीचे दिया पूरा लिंक चुनकर कॉपी करें।')); if (!navigator.clipboard) setFeedback('नीचे दिया पूरा लिंक चुनकर कॉपी करें।'); }}><Copy size={15}/> लिंक कॉपी</button><button aria-label="बंद करें" onClick={clearAccess}><X size={18}/></button></div>
      {!persisted && <p className="recipient-help">इस ब्राउज़र में लिंक सहेजा नहीं जा सकता। पेज दोबारा खोलने के लिए पूरा लिंक रखें।</p>}
      <details className="recipient-link"><summary>पूरा लिंक</summary><input readOnly value={fullLink} onFocus={e => e.target.select()} aria-label="पूरा निजी लिंक"/></details>
      {card?.is_seed && <p className="sample-label">Sample data · उदाहरण</p>}
      <h1>{card ? `${card.sender_name} का संदेश` : 'संदेश खोल रहे हैं…'}</h1>
      {feedback && <p role="status">{feedback}</p>}{error && <p className="recipient-error" role="alert">{error}</p>}
      {!card && <button className="recipient-secondary" onClick={() => { setError(''); cardRequest<CardDocument>(token, '/api/card').then(setCard).catch(handleError); }}>दोबारा खोलें</button>}
      {card && step === 'ready' && <button className="recipient-primary" onClick={() => void playMessage()}><Play size={48} fill="currentColor"/> सुनें</button>}
      {step === 'playing' && <><p>असली आवाज़ और हिंदी अनुवाद</p><button className="recipient-primary" onClick={() => { if (paused) void audio.current?.play().then(() => setPaused(false)).catch(handleError); else { audio.current?.pause(); setPaused(true); } }}>{paused ? <Play size={46}/> : <Pause size={46}/>} {paused ? 'फिर सुनें' : 'ठहरें'}</button><button className="recipient-secondary" onClick={() => { stopAudio(); setStep('reply'); }}>सुनना बंद करें</button></>}
      {step === 'reply' && <><label className="recipient-consent"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)}/> मैं अपना जवाब रिकॉर्ड करके अनुवाद के लिए भेजने से सहमत हूँ।</label><button className="recipient-primary" disabled={!consent} onClick={() => void startReply()}><Mic size={48}/> जवाब दें</button><div className="recipient-audio-choices"><button onClick={() => void playMessage('original')}>असली आवाज़</button><button onClick={() => void playMessage('translation')}>हिंदी AI अनुवाद</button></div></>}
      {step === 'preparing' && <p role="status">रिकॉर्ड करने का तरीका सुनें…</p>}
      {step === 'recording' && !recorder.error && <><p className="recipient-timer" role="timer">{recorder.seconds} / 30 सेकंड</p><button className="recipient-primary recipient-stop" onClick={() => recorder.stop()}><Square size={48} fill="currentColor"/> रोकें</button></>}
      {recorder.error && step !== 'sent' && <div className="recipient-error" role="alert"><p>माइक्रोफ़ोन की अनुमति और कनेक्शन जाँचें। रिकॉर्डिंग के लिए ब्राउज़र की सेटिंग में अनुमति दें।</p><button className="recipient-secondary" onClick={() => { recorder.reset(); setStep('reply'); }}>वापस / दोबारा कोशिश</button><button className="recipient-secondary" onClick={() => { stopAudio(); void clip('/prompts/hi/permission.wav').catch(() => {}); }}>मदद सुनें</button></div>}
      {step === 'review' && recorder.recording && <><p>अपना जवाब सुन लें।</p><audio controls src={recorder.recording.url} onPlay={stopAudio} aria-label="अपना रिकॉर्ड किया जवाब"/><button className="recipient-primary" onClick={() => void send()}><Send size={44}/> भेजें</button><button className="recipient-secondary" onClick={() => { recorder.reset(); setStep('reply'); }}><RefreshCw size={22}/> फिर से रिकॉर्ड करें</button></>}
      {step === 'sending' && <p role="status">भेज रहे हैं…</p>}
      {step === 'sent' && <><div className="recipient-sent">✓</div><h2>जवाब भेज दिया।</h2><p>{jobId ? 'अनुवाद तैयार हो रहा है।' : 'आपका परिवार इसे सुन सकेगा।'}</p>{failedJob && <button className="recipient-primary" onClick={() => { void cardRequest<{job_id: string}>(token, `/api/jobs/${failedJob}/retry`, { method: 'POST', body: '{}' }, crypto.randomUUID()).then(r => { setFailedJob(''); setJobId(r.job_id); setError(''); }).catch(handleError); }}>दोबारा कोशिश करें</button>}</>}
    </section>}
  </main>;
}
