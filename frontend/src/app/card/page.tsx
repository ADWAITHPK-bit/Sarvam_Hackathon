"use client";
import { useCallback, useEffect, useRef, useState } from 'react';
import { Copy, ExternalLink, Mic, Pause, Play, RefreshCw, Send, Square, X } from 'lucide-react';
import { cardRequest, CardError } from '@/lib/card-api';
import { useRecorder } from '@/hooks/useRecorder';
import { recipientCopy } from '@/lib/recipient-copy';
import { language, languages } from '@/lib/languages';
import type { Job } from '@/lib/types';

type CardDocument = { card_id: string; sender_name: string; language: string; original_asset_id: string; translated_asset_id: string; is_seed: boolean; kind?: 'text' | 'photo'; text?: string };
type Step = 'ready' | 'playing' | 'reply' | 'preparing' | 'recording' | 'review' | 'sending' | 'sent';
const TOKEN_KEY = 'baatcheet.cardToken';
export default function RecipientCard() {
  const recorder = useRecorder();
  const [token, setToken] = useState('');
  const [card, setCard] = useState<CardDocument | null>(null);
  const [cardLanguage, setCardLanguage] = useState('hi-IN');
  const copy = recipientCopy(card?.language || cardLanguage);
  const t = copy.text;
  const prompt = (id: string) => `/prompts/${(card?.language || 'hi-IN').split('-')[0]}/${id}.wav`;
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
  const [photoUrl, setPhotoUrl] = useState('');
  const [replyText, setReplyText] = useState('');
  const [textSent, setTextSent] = useState(false);
  const [textSending, setTextSending] = useState(false);
  const textKey = useRef('');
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
    setError(t.error);
  }
  useEffect(() => {
    function initialize() {
      stopAudio(); recorder.reset(); setStep('ready'); setError(''); setFeedback(''); setConsent(false); setUnavailable(false); setCard(null); setJobId(''); setFailedJob('');
      let value = window.location.hash.slice(1);
      try { const savedLanguage = sessionStorage.getItem('baatcheet.cardLanguage'); if (languages.some(l => l.code === savedLanguage)) setCardLanguage(savedLanguage!); if (value) sessionStorage.setItem(TOKEN_KEY, value); else value = sessionStorage.getItem(TOKEN_KEY) || ''; setPersisted(true); }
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
      setCardLanguage(value.language); try { sessionStorage.setItem('baatcheet.cardLanguage', value.language); } catch {}
      try { const saved = JSON.parse(sessionStorage.getItem('baatcheet.cardReplyJob') || 'null'); if (saved?.cardId === value.card_id) { setJobId(saved.jobId); setStep('sent'); } } catch { /* Reply recovery is optional when storage is unavailable. */ }
    }).catch(e => { if (active) handleError(e); });
    return () => { active = false; };
  // Access errors clear the capability, never copy it into an error message.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);
  useEffect(() => {
    let active = true;
    let url = '';
    setPhotoUrl('');
    if (token && card?.kind === 'photo' && card.original_asset_id) {
      cardRequest<string>(token, '/api/media/' + card.original_asset_id).then(value => {
        url = value;
        if (active) setPhotoUrl(value); else URL.revokeObjectURL(value);
      }).catch(e => { if (active) handleError(e); });
    }
    return () => { active = false; if (url) URL.revokeObjectURL(url); };
  // Access errors are handled by the same card error handler.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, card?.kind, card?.original_asset_id]);
  async function sendText() {
    if (!replyText.trim() || textSending) return;
    setTextSending(true); setError('');
    try {
      textKey.current ||= crypto.randomUUID();
      await cardRequest(token, '/api/card/text-replies', { method: 'POST', body: JSON.stringify({ text: replyText.trim() }) }, textKey.current);
      setTextSent(true); setReplyText(''); textKey.current = '';
    } catch (e) { handleError(e); } finally { setTextSending(false); }
  }
  useEffect(() => {
    if (!token || !jobId) return;
    let active = true; let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try { const job = await cardRequest<Job>(token, `/api/jobs/${jobId}`); if (!active) return;
        if (job.state === 'failed') { setFailedJob(job.id); setJobId(''); setError(t.failed); }
        else if (job.state === 'succeeded') { setJobId(''); setFeedback(t.received); try { sessionStorage.removeItem('baatcheet.cardReplyJob'); } catch {} }
        else timer = setTimeout(poll, 2500);
      } catch (e) { if (active) { handleError(e); timer = setTimeout(poll, 5000); } }
    }
    void poll(); return () => { active = false; clearTimeout(timer); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, jobId]);
  useEffect(() => {
    if (recorder.recording && step === 'recording') {
      setStep('review'); const run = generation.current; const url = recorder.recording.url;
      void (async () => { await clip(prompt('recording_stop')); if (run !== generation.current) return; await clip(url); if (run === generation.current) await clip(prompt('review')); })().catch(() => {});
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
      if (which === 'both') await clip(prompt('listen'));
      if (run !== generation.current) return;
      if (which !== 'translation') await playAsset(card.original_asset_id);
      if (run !== generation.current) return;
      if (which !== 'original') { await clip(prompt('ai_translation')); if (run === generation.current) await playAsset(card.translated_asset_id); }
      if (run !== generation.current) return;
      setStep('reply');
    } catch (e) { if (run === generation.current) { handleError(e); setStep('ready'); } }
  }
  async function startReply() {
    if (!consent) return;
    stopAudio(); const run = generation.current; setStep('preparing'); setError('');
    try { await cardRequest(token, '/api/card'); if (run !== generation.current) return; await clip(prompt('recording_start')); if (run !== generation.current) return;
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
      void clip(prompt('send')).catch(() => {});
    } catch (e) { handleError(e); setStep('review'); } finally { uploading.current = false; }
  }
  return <main className="recipient-shell" lang={language(card?.language || cardLanguage).locale}><div className="recipient-brand">BaatCheet<span>.</span></div><audio ref={audio} controls={step === "playing"} aria-label={t.audio}/>
    {!initialized ? <p role="status">{t.loading}</p> : unavailable ? <section className="recipient-card"><h1>{t.unavailable}</h1><p>{t.newLink}</p></section> : <section className="recipient-card">
      <div id="card-handoff" className="recipient-handoff"><a href={fullLink} target="_blank" rel="noreferrer"><ExternalLink size={15}/> {t.openBrowser}</a><button onClick={() => { void navigator.clipboard?.writeText(fullLink).then(() => setFeedback(t.copied)).catch(() => setFeedback(t.copyHelp)); if (!navigator.clipboard) setFeedback(t.copyHelp); }}><Copy size={15}/> {t.copy}</button><button aria-label={t.close} onClick={clearAccess}><X size={18}/></button></div>
      {!persisted && <p className="recipient-help">{t.storageHelp}</p>}
      <details className="recipient-link"><summary>{t.fullLink}</summary><input readOnly value={fullLink} onFocus={e => e.target.select()} aria-label={t.privateLink}/></details>
      {card?.is_seed && <p className="sample-label">Sample data</p>}
      <h1>{card ? t.message.replace('{name}', card.sender_name) : t.opening}</h1>
      {feedback && <p role="status">{feedback}</p>}{error && <p className="recipient-error" role="alert">{error}</p>}
      {!card && <button className="recipient-secondary" onClick={() => { setError(''); cardRequest<CardDocument>(token, '/api/card').then(setCard).catch(handleError); }}>{t.retryOpen}</button>}
      {card?.kind && <div className="recipient-text-message">
        {card.kind === 'photo' && (photoUrl ? <img src={photoUrl} alt="Shared photo"/> : <p role="status">{t.loading}</p>)}
        {card.text && <p>{card.text}</p>}
        {textSent ? <p role="status">✓ {t.sent}</p> : <form onSubmit={e => { e.preventDefault(); void sendText(); }}>
          <label>{t.reply}<textarea value={replyText} maxLength={2000} onChange={e => { setReplyText(e.target.value); textKey.current = ''; }}/></label>
          <button className="recipient-primary" disabled={!replyText.trim() || textSending}><Send size={28}/> {t.send}</button>
        </form>}
      </div>}
      {card && !card.kind && step === 'ready' && <button className="recipient-primary" onClick={() => void playMessage()}><Play size={48} fill="currentColor"/> {t.play}</button>}
      {step === 'playing' && <><p>{t.voices}</p><button className="recipient-primary" onClick={() => { if (paused) void audio.current?.play().then(() => setPaused(false)).catch(handleError); else { audio.current?.pause(); setPaused(true); } }}>{paused ? <Play size={46}/> : <Pause size={46}/>} {paused ? t.resume : t.pause}</button><button className="recipient-secondary" onClick={() => { stopAudio(); setStep('reply'); }}>{t.stopPlayback}</button></>}
      {step === 'reply' && <><label className="recipient-consent"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)}/> {t.consent}</label><button className="recipient-primary" disabled={!consent} onClick={() => void startReply()}><Mic size={48}/> {t.reply}</button><div className="recipient-audio-choices"><button onClick={() => void playMessage('original')}>{t.original}</button><button onClick={() => void playMessage('translation')}>{t.translation}</button></div></>}
      {step === 'preparing' && <p role="status">{t.preparing}</p>}
      {step === 'recording' && !recorder.error && <><p className="recipient-timer" role="timer">{recorder.seconds} / 30 {t.seconds}</p><button className="recipient-primary recipient-stop" onClick={() => recorder.stop()}><Square size={48} fill="currentColor"/> {t.stop}</button></>}
      {recorder.error && step !== 'sent' && <div className="recipient-error" role="alert"><p>{t.permission}</p><button className="recipient-secondary" onClick={() => { recorder.reset(); setStep('reply'); }}>{t.back}</button><button className="recipient-secondary" onClick={() => { stopAudio(); void clip(prompt('permission')).catch(() => {}); }}>{t.help}</button></div>}
      {step === 'review' && recorder.recording && <><p>{t.review}</p><audio controls src={recorder.recording.url} onPlay={stopAudio} aria-label={t.yourRecording}/><button className="recipient-primary" onClick={() => void send()}><Send size={44}/> {t.send}</button><button className="recipient-secondary" onClick={() => { recorder.reset(); setStep('reply'); }}><RefreshCw size={22}/> {t.again}</button></>}
      {step === 'sending' && <p role="status">{t.sending}</p>}
      {step === 'sent' && <><div className="recipient-sent">✓</div><h2>{t.sent}</h2><p>{jobId ? t.processing : t.delivered}</p>{failedJob && <button className="recipient-primary" onClick={() => { void cardRequest<{job_id: string}>(token, `/api/jobs/${failedJob}/retry`, { method: 'POST', body: '{}' }, crypto.randomUUID()).then(r => { setFailedJob(''); setJobId(r.job_id); setError(''); }).catch(handleError); }}>{t.retry}</button>}</>}
    </section>}
  </main>;
}
