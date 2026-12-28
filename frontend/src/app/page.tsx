"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { Search, MessageCircle, Phone, PanelRight, Monitor, Smartphone, LockKeyhole, ArrowDown, ArrowLeft, ArrowRight, Check, CheckCheck, ChevronDown, CircleHelp, Clock3, Flower2, Globe2, Headphones, Heart, LoaderCircle, LogOut, Mic, Plus, RefreshCw, ShieldCheck, Square, Volume2, X } from "lucide-react";
import { language, languages } from "@/lib/languages";
import { api, audioUrl } from "@/lib/api";
import { configured, supabase } from "@/lib/supabase";
import type { DateExpression, FamilyMember, Job, Message } from "@/lib/types";
import { useRecorder } from "@/hooks/useRecorder";
import { FamilyTools } from "@/components/FamilyTools";

function errorText(error: unknown) { return error instanceof Error ? error.message : "Something went wrong. Please try again."; }
const stages: Record<string, string> = {
  extract_topics: "Finding things to follow up", verify_quotes: "Checking topics against the original words",
  queued: "Your message is in the queue", normalize: "Preparing your recording", transcribe: "Listening to your words",
  translate: "Translating your message", back_translate: "Translating it back for your review", extract_dates: "Finding dates to check",
  synthesize: "Creating your approved translated voice", complete: "Ready for you"
};

export default function Home() {
  const [layout, setLayout] = useState('desktop');
  const [phoneDevice, setPhoneDevice] = useState(false);
  const [mobileScreen, setMobileScreen] = useState('chats');
  const [search, setSearch] = useState('');
  const recorder = useRecorder();
  const [session, setSession] = useState<Session | null>(null);
  const [families, setFamilies] = useState<FamilyMember[]>([]);
  const [familyId, setFamilyId] = useState("");
  const [familyDialog, setFamilyDialog] = useState(false);
  const [authDialog, setAuthDialog] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const [job, setJob] = useState<Job | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sourceLanguage, setSourceLanguage] = useState("auto");
  const [consent, setConsent] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [translation, setTranslation] = useState("");
  const [playback, setPlayback] = useState<string | null>(null);
  const [original, setOriginal] = useState<string | null>(null);
  const [history, setHistory] = useState<Message[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [historyRefresh, setHistoryRefresh] = useState(0);
  const [pendingNote, setPendingNote] = useState<Pick<Message, "id"> | null>(null);
  const retryKeys = useRef(new Map<string, string>());
  const player = useRef<HTMLAudioElement | null>(null);
  const jobFailures = useRef(0);
  const selected = families.find(f => f.id === familyId);
  const targetName = language(message?.target_language || selected?.native_language || 'hi-IN').name;
  const backName = language(message?.back_translation_language || (sourceLanguage === 'auto' ? 'en-IN' : sourceLanguage)).name;
  const working = busy || Boolean(jobId) || recorder.state === "requesting";
  const dirty = Boolean(message && (transcript !== message.transcript || translation !== message.target_text));
  const inbound = message?.direction === "inbound";
  const readyReview = message?.review_state === "needs_review" && !inbound;

  useEffect(() => {
    const coarseTouch = window.matchMedia('(pointer: coarse) and (hover: none)');
    const updatePhoneLayout = () => {
      const mobileHint = (navigator as Navigator & { userAgentData?: { mobile?: boolean } }).userAgentData?.mobile;
      const phoneAgent = mobileHint === true || /iPhone|iPod|Android.*Mobile|Windows Phone/i.test(navigator.userAgent);
      const compactScreen = Math.min(window.screen.width, window.screen.height) <= 760;
      // Use the physical screen's short side, not the viewport's current width:
      // rotating a phone must not switch its conversation to desktop panes.
      setPhoneDevice(phoneAgent || (coarseTouch.matches && compactScreen));
    };
    updatePhoneLayout();
    coarseTouch.addEventListener('change', updatePhoneLayout);
    window.addEventListener('resize', updatePhoneLayout);
    window.screen.orientation?.addEventListener('change', updatePhoneLayout);
    return () => {
      coarseTouch.removeEventListener('change', updatePhoneLayout);
      window.removeEventListener('resize', updatePhoneLayout);
      window.screen.orientation?.removeEventListener('change', updatePhoneLayout);
    };
  }, []);

  function keyFor(value: string) {
    if (!retryKeys.current.has(value)) retryKeys.current.set(value, crypto.randomUUID());
    return retryKeys.current.get(value)!;
  }
  const acceptMessage = useCallback((item: Message) => {
    setMessage(item); setTranscript(item.transcript || ""); setTranslation(item.target_text || ""); setReviewed(false);
    if (["processing", "generating_audio"].includes(item.review_state) && item.current_job_id) setJobId(item.current_job_id);
  }, []);
  const loadFamilies = useCallback(async () => {
    try {
      const result = await api<{items: FamilyMember[]}>("/api/family");
      setFamilies(result.items); setFamilyId(old => old || result.items[0]?.id || "");
    } catch (e) { setError(errorText(e)); }
  }, []);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data, error }) => { setSession(data.session); if (error) setError("The sign-in link could not be verified. Request a fresh sign-in email or enter its code."); });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_, next) => {
      setSession(next);
      if (next) setAuthDialog(false);
      if (!next) { setFamilies([]); setFamilyId(""); setMessage(null); setJobId(null); setJob(null); setHistory([]); setHistoryError(""); setPendingNote(null); retryKeys.current.clear(); recorder.reset(); }
    });
    return () => subscription.unsubscribe();
  // Recorder reset is stable; subscribe once rather than on every recording state change.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { if (session) void loadFamilies(); }, [session, loadFamilies, historyRefresh, message?.review_state]);
  useEffect(() => {
    let active = true;
    setHistory([]); setHistoryError("");
    if (!session || !familyId) { setHistoryLoading(false); return; }
    setHistoryLoading(true);
    api<{items: Message[]}>(`/api/family/${familyId}/messages`)
      .then(r => { if (active) setHistory(r.items); })
      .catch(e => { if (active) setHistoryError(errorText(e)); })
      .finally(() => { if (active) setHistoryLoading(false); });
    return () => { active = false; };
  }, [session, familyId, message?.review_state, message?.revision, historyRefresh]);
  useEffect(() => {
    if (!jobId) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const next = await api<Job>(`/api/jobs/${jobId}`);
        if (!active) return;
        jobFailures.current = 0; setJob(next);
        if (next.state === "succeeded" || next.state === "failed") {
          const result = await api<Message>(`/api/messages/${next.message_id}`);
          if (!active) return;
          acceptMessage(result); setJobId(null);
          if (next.error) setError(next.error.message);
          return;
        }
      } catch (e) {
        if (!active) return;
        jobFailures.current += 1;
        if (jobFailures.current >= 5) { setError("Connection interrupted. Resume checking when you’re online; the server keeps processing."); setJobId(null); return; }
      }
      if (active) timer = setTimeout(poll, 2000);
    }
    void poll();
    return () => { active = false; clearTimeout(timer); };
  }, [jobId, acceptMessage]);
  useEffect(() => {
    setPlayback(null);
    if (!message?.translated_asset_id || !session) return;
    let cancelled = false; let url: string | null = null;
    audioUrl(message.translated_asset_id).then(value => { url = value; if (!cancelled) setPlayback(value); else URL.revokeObjectURL(value); }).catch(e => { if (!cancelled) setError(errorText(e)); });
    return () => { cancelled = true; if (url) URL.revokeObjectURL(url); };
  }, [message?.translated_asset_id, session]);
  useEffect(() => {
    setOriginal(null);
    if (!message?.original_asset_id || !session) return;
    let cancelled = false; let url: string | null = null;
    audioUrl(message.original_asset_id).then(value => { url = value; if (!cancelled) setOriginal(value); else URL.revokeObjectURL(value); }).catch(e => { if (!cancelled) setError(errorText(e)); });
    return () => { cancelled = true; if (url) URL.revokeObjectURL(url); };
  }, [message?.original_asset_id, session]);

  async function act(action: () => Promise<void>) {
    setBusy(true); setError(""); try { await action(); } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  }
  async function submitRecording() {
    if (!recorder.recording || !familyId || !consent) return;
    await act(async () => {
      const capture = recorder.recording!;
      const form = new FormData();
      const extension = capture.blob.type.includes("mp4") ? "mp4" : capture.blob.type.includes("ogg") ? "ogg" : "webm";
      form.append("audio", capture.blob, `recording.${extension}`);
      form.append("metadata", JSON.stringify({ family_member_id: familyId, source_language: sourceLanguage,
        recorded_at: capture.recordedAt, recording_timezone: capture.timezone, consent: true }));
      const result = await api<{job_id: string}>("/api/messages", { method: "POST", body: form }, keyFor(`upload:${capture.recordedAt}:${familyId}:${sourceLanguage}`));
      recorder.reset();
      setJob(null); setJobId(result.job_id);
    });
  }
  async function saveEdit(field: "transcript" | "target_text") {
    if (!message) return;
    await act(async () => {
      const result = await api<{job_id: string}>(`/api/messages/${message.id}`, {
        method: "PATCH", body: JSON.stringify({ revision: message.revision, [field]: field === "transcript" ? transcript : translation })
      });
      setReviewed(false); setPlayback(null); setJob(null); setJobId(result.job_id);
    });
  }
  async function decideDate(date: DateExpression, resolved: string | null) {
    if (!message) return;
    await act(async () => {
      await api(`/api/messages/${message.id}/dates/${date.id}`, { method: "PUT", body: JSON.stringify({ revision: message.revision, status: resolved ? "confirmed" : "unresolved", resolved_date: resolved }) });
      setMessage(await api<Message>(`/api/messages/${message.id}`)); setReviewed(false);
    });
  }
  async function approve() {
    if (!message) return;
    await act(async () => {
      const result = await api<{job_id: string}>(`/api/messages/${message.id}/approve`, { method: "POST", body: JSON.stringify({ revision: message.revision, back_translation_reviewed: true }) }, keyFor(`approve:${message.id}:${message.revision}`));
      setJob(null); setJobId(result.job_id);
    });
  }
  function newRecording() { recorder.reset(); setMessage(null); setJob(null); setReviewed(false); setError(""); setConsent(false); }
  function composeNote() {
    if (working || recorder.state === 'recording') return;
    if (dirty || recorder.recording) { setError('Save your changes or use New voice note / Record again before starting another note.'); return; }
    if (!session) { setAuthDialog(true); return; }
    newRecording(); setMobileScreen('chat');
    requestAnimationFrame(() => document.getElementById('compose')?.scrollTo({ top:999999, behavior:'smooth' }));
  }
  async function openSavedNote(item: Pick<Message, "id">) {
    setPendingNote(null); setMobileScreen("chat");
    await act(async () => {
      const current = await api<Message>(`/api/messages/${item.id}`);
      const currentJob = current.current_job_id ? await api<Job>(`/api/jobs/${current.current_job_id}`) : null;
      // Leave the current work intact if either request fails.
      recorder.reset(); setConsent(false); setJobId(null); setJob(currentJob); acceptMessage(current);
      requestAnimationFrame(() => document.getElementById("message-review")?.focus());
    });
  }

  function requestOpenNote(item: Pick<Message, "id">) {
    if (dirty || (!message && recorder.recording)) setPendingNote(item);
    else void openSavedNote(item);
  }
  const afterDeletion = useCallback(() => {
    recorder.reset(); setMessage(null); setJob(null); setJobId(null); setReviewed(false); setConsent(false); setHistoryRefresh(v => v + 1);
  }, [recorder.reset]);

  return <>
    <div className={`preview-toolbar ${phoneDevice ? 'phone-toolbar' : ''}`}><span><MessageCircle size={16}/> BaatCheet <small>Family, in every language.</small></span><div role="group" aria-label="Layout preview"><button className={layout === 'mobile' ? 'active' : ''} onClick={() => setLayout('mobile')}><Smartphone size={14}/> Mobile</button><button className={layout === 'desktop' ? 'active' : ''} onClick={() => setLayout('desktop')}><Monitor size={14}/> Desktop</button></div></div>
    <div className={`app-shell ${!phoneDevice && layout === 'mobile' ? 'mobile-preview' : ''} ${phoneDevice ? 'phone-device' : ''}`} data-screen={mobileScreen}>
    <nav className="app-rail" aria-label="App navigation"><button className="rail-brand" aria-label="BaatCheet chats" onClick={() => setMobileScreen('chats')}><MessageCircle size={25}/></button><button className="rail-active" aria-label="Chats" onClick={() => setMobileScreen('chats')}><MessageCircle size={23}/></button><button aria-label="Open Family Thread" onClick={() => setMobileScreen('thread')}><Heart size={22}/></button><div className="rail-spacer"/><ShieldCheck size={20}/><button aria-label={session ? 'Account: sign out' : 'Account: sign in'} onClick={() => session ? void supabase?.auth.signOut() : setAuthDialog(true)}><LogOut size={21}/></button></nav>
    <aside className="sidebar">
      <header className="sidebar-header"><a className="brand" href="/">BaatCheet<span>.</span></a><button className="icon-button" aria-label="Add a family member" onClick={() => session ? setFamilyDialog(true) : setAuthDialog(true)}><Plus size={23}/></button></header>
      <div className="chat-search"><Search size={17}/><input aria-label="Search family" placeholder="Search your family" value={search} onChange={e => setSearch(e.target.value)}/></div>
      <div className="chat-filters"><span className="selected">All chats</span><span>Family</span><span className="language-total">11 languages</span></div>
      <div className="sidebar-content">
      {families.filter(f => `${f.name} ${f.relationship} ${language(f.native_language).name}`.toLowerCase().includes(search.toLowerCase())).map((family, i) => <button className={`person ${family.id === familyId ? 'selected' : ''}`} key={family.id} disabled={working || recorder.state === 'recording'} onClick={() => { if (family.id !== familyId && (dirty || recorder.recording)) { setError('Save your changes or choose New voice note before switching family.'); setMobileScreen('chat'); return; } if (family.id !== familyId) { newRecording(); setFamilyId(family.id); setHistory([]); } setMobileScreen('chat'); }}><span className={`avatar avatar-${i % 3}`}>{family.name.slice(0, 1).toUpperCase()}</span><span className="person-copy"><strong>{family.name}</strong><small>{family.relationship} · {language(family.native_language).native}</small><span className="person-preview"><Mic size={12}/> {(family.id === familyId ? history[0]?.transcript : family.last_voice_note?.transcript) || 'Start with a little hello'}</span></span><span className="person-end"><small>{(family.id === familyId ? history[0]?.recorded_at : family.last_voice_note?.recorded_at) ? new Date((family.id === familyId ? history[0]?.recorded_at : family.last_voice_note?.recorded_at)!).toLocaleDateString(undefined, { month:'short', day:'numeric' }) : ''}</small>{Boolean(family.open_topic_count) && <span className="unread-count">{family.open_topic_count}</span>}</span></button>)}
      {!families.length && <div className="people-empty"><span className="empty-icon"><Heart size={30}/></span><h2>Your people, closer.</h2><p>Voice notes that speak their language. Add your family to start a conversation.</p><button className="primary-button" onClick={() => session ? setFamilyDialog(true) : setAuthDialog(true)}><Plus size={16}/>{session ? 'Add your first person' : 'Sign in to get started'}</button></div>}
      {families.length > 0 && !families.some(f => `${f.name} ${f.relationship} ${language(f.native_language).name}`.toLowerCase().includes(search.toLowerCase())) && <p className="empty-search">No matching family members.</p>}
      </div><div className="sidebar-bottom"><LockKeyhole size={13}/><span>Private recordings. Shared with your family.</span>{session && <button className="icon-button" aria-label="Sign out of BaatCheet" onClick={() => void supabase?.auth.signOut()}><LogOut size={16}/></button>}</div>
    </aside>
    <section className="conversation">
      <header className="chat-header"><button className="icon-button mobile-back" aria-label="Back to chats" onClick={() => setMobileScreen('chats')}><ArrowLeft size={22}/></button><span className="avatar">{selected?.name.slice(0,1).toUpperCase() || <MessageCircle size={24}/>}</span><div className="chat-contact"><strong>{selected?.name || 'Your family space'}</strong><small>{selected ? `${selected.relationship} · ${language(selected.native_language).name} · ${language(selected.native_language).native}` : 'A familiar voice. In their language.'}</small></div><div className="chat-header-actions">{selected && <><button className="icon-button" aria-label="Call family member" onClick={() => document.getElementById('before-call')?.click()}><Phone size={20}/></button><button className="icon-button" aria-label="Show Family Thread" onClick={() => setMobileScreen('thread')}><PanelRight size={21}/></button></>}<button className="account-button" onClick={() => session ? void supabase?.auth.signOut() : setAuthDialog(true)}>{session ? 'Sign out' : 'Sign in'}</button></div></header>
      <main id="compose" className="conversation-scroll">
        {!session && <section className="welcome-chat"><span className="welcome-mark"><MessageCircle size={48}/><span><Globe2 size={23}/></span></span><h1>Same family.<br/><span>Every language.</span></h1><p>Your little updates, in the words they know best.<br/>Record, check the meaning, and send a familiar hello.</p><div className="welcome-languages">हिंदी <span>·</span> தமிழ் <span>·</span> മലയാളം <span>·</span> +8</div><button className="primary-button" onClick={() => setAuthDialog(true)}>Connect with your family <ArrowRight size={17}/></button><small><LockKeyhole size={13}/> Your recordings are private. You approve before sharing.</small></section>}
        {session && <><div className="conversation-day">{message ? new Date(message.recorded_at).toLocaleDateString(undefined, { month:'long', day:'numeric' }) : 'Your family conversation'}</div><p className="chat-privacy"><LockKeyhole size={12}/> Translation is AI-generated. Check the meaning before you share.</p></>}
        {!configured && <div className="setup-notice" role="status"><CircleHelp size={18}/><p>Connect Supabase to sign in and save voice notes. <button className="text-button" onClick={() => setAuthDialog(true)}>Connection details</button></p></div>}

        {session && familyId && <SavedNotes items={history} familyName={selected?.name || 'your family'} activeId={message?.id} loading={historyLoading} error={historyError} disabled={working || recorder.state === 'recording'} onRefresh={() => setHistoryRefresh(v => v + 1)} onOpen={requestOpenNote}/>}
        <div className={`compose-column ${!session ? 'signed-out-compose' : ''}`}>
          {!message && <section className="panel recorder-panel"><div className="panel-heading"><div><p className="eyebrow">NEW VOICE MESSAGE</p><h2>Record a voice note</h2></div><span className="time-chip"><Clock3 size={13}/> Up to 30 sec</span></div>
            <div className="recipient-row"><span>For</span>{families.length ? <div className="select-wrap"><select aria-label="Family member" value={familyId} disabled={working || recorder.state === "recording" || Boolean(recorder.recording)} onChange={e => { setFamilyId(e.target.value); setHistory([]); }}>{families.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}</select><ChevronDown size={14}/></div> : <button className="recipient-add" onClick={() => session ? setFamilyDialog(true) : setAuthDialog(true)}><Plus size={15}/> Someone you love</button>}<span className="recipient-language">{targetName} <span lang={language(selected?.native_language).locale}>{language(selected?.native_language).native}</span></span></div>
            <div className={`recording-well ${recorder.state === "recording" ? "is-recording" : ""}`}>
              <div className="recording-orbit"><button className={`record-button ${recorder.state === "recording" ? "stop-button" : ""}`} aria-label={recorder.state === "recording" ? "Stop recording" : "Start recording"} disabled={working || Boolean(recorder.recording)} onClick={() => { if (!session) setAuthDialog(true); else if (!familyId) setFamilyDialog(true); else if (!consent) setError("Please agree to audio processing below before recording."); else if (recorder.state === "recording") recorder.stop(); else void recorder.start(); }}>{recorder.state === "requesting" ? <LoaderCircle className="spin" size={31}/> : recorder.state === "recording" ? <Square size={25} fill="currentColor"/> : <Mic size={33} strokeWidth={1.6}/>}</button></div>
              <h3>{recorder.state === "recording" ? "We’re listening." : recorder.recording ? "A little of you, captured." : "Your voice. Their favourite sound."}</h3>
              <p>{recorder.state === "recording" ? `${String(recorder.seconds).padStart(2, "0")} / 30 seconds · Tap to stop` : recorder.recording ? "Listen once, or try again. There’s no rush." : "Tap the mic and speak naturally in any of our 11 languages."}</p>
              {recorder.state === "recording" && <div className="record-progress" role="progressbar" aria-label="Recording duration" aria-valuemin={0} aria-valuemax={30} aria-valuenow={recorder.seconds}><span style={{ width: `${recorder.seconds / 30 * 100}%` }}/></div>}
              {recorder.recording && <div className="capture-playback"><audio controls src={recorder.recording.url} aria-label="Your original recording"/><button className="text-button" onClick={newRecording} disabled={working}><RefreshCw size={14}/> Record again</button></div>}
            </div>
            <div className="recorder-options"><label>Speaking in <select aria-label="Recording language" value={sourceLanguage} disabled={working || recorder.state === "recording" || Boolean(recorder.recording)} onChange={e => setSourceLanguage(e.target.value)}><option value="auto">Auto-detect / mixed languages</option>{languages.map(l => <option key={l.code} value={l.code}>{l.name} · {l.native}</option>)}</select></label><span><Headphones size={14}/> Original voice stays with your message</span></div>
            <label className="consent"><input type="checkbox" checked={consent} disabled={working || recorder.state === "recording"} onChange={e => setConsent(e.target.checked)}/><span>I agree to this recording and its text being processed by Sarvam AI to create the translation.</span></label>
            <div className="panel-footer"><span><ShieldCheck size={14}/> Review before anything is shared.</span><button className="primary-button" disabled={!recorder.recording || !familyId || !consent || working} onClick={() => void submitRecording()}>{busy ? <LoaderCircle className="spin" size={16}/> : null} Translate & review <ArrowRight size={16}/></button></div>
          </section>}

          {jobId && <section className="processing-card" role="status" aria-live="polite"><LoaderCircle className="spin" size={23}/><div><strong>{(inbound && job?.stage === "translate" ? "Translating the reply into English" : stages[job?.stage || "queued"]) || "Preparing your message"}</strong><p>Your original recording is safe. This can take a moment.</p></div></section>}

          {message && <section id="message-review" tabIndex={-1} className="panel review-panel"><div className="panel-heading"><div><p className="eyebrow">{inbound ? "A VOICE FROM HOME" : "MAKE SURE IT SOUNDS LIKE YOU"}</p><h2>{inbound ? `Reply from ${selected?.name || "your family"}` : message.review_state === "ready" ? "Ready for a little connection." : "Your words, across languages."}</h2></div><span className="revision-badge">Version {message.revision}</span></div>
            {message.is_seed && <div className="sample-label">Sample data · not a real family message</div>}
            <p className="review-intro">{inbound ? "From" : "For"} <strong>{selected?.name}</strong> · {inbound ? `Their ${language(message.source_language).name} reply is translated into ${targetName} below. Check the original audio when meaning is unclear.` : `Check the ${backName} back-translation even if you don’t read ${targetName}. AI can miss context.`}</p>
            {original && <div className="original-audio"><span><Mic size={15}/> {inbound ? "Their original voice" : "Your original voice"}</span><audio controls src={original} aria-label="Original message audio"/></div>}
            <div className="translation-grid"><div className="text-pane"><label htmlFor="transcript">{inbound ? "THEIR ORIGINAL WORDS" : "WHAT YOU SAID"} <span>{inbound ? `${language(message.source_language).name} transcript` : "Original transcript"}</span></label><textarea id="transcript" lang={language(message.source_language).locale} maxLength={1000} value={transcript} disabled={working} onChange={e => { setTranscript(e.target.value); setReviewed(false); }}/><button className="text-button" disabled={working || !transcript.trim() || transcript === message.transcript} onClick={() => void saveEdit("transcript")}>Save & translate again <RefreshCw size={13}/></button></div><div className="text-pane hindi-pane"><label htmlFor="translation">{inbound ? `IN ${targetName.toUpperCase()} FOR YOU` : "WHAT THEY’LL HEAR"} <span>{targetName} · AI-generated</span></label><textarea id="translation" lang={language(message.target_language).locale} maxLength={1000} value={translation} disabled={working} onChange={e => { setTranslation(e.target.value); setReviewed(false); }}/><button className="text-button" disabled={working || !translation.trim() || translation === message.target_text || transcript !== message.transcript} onClick={() => void saveEdit("target_text")}>Save & check in {backName} <RefreshCw size={13}/></button></div>
            <div className={`back-translation ${dirty ? "stale" : ""}`}><span className="back-icon"><ArrowDown size={18}/></span><div><p className="eyebrow">BACK IN {backName.toUpperCase()} · AI-GENERATED</p><p>{dirty ? (inbound ? "Save your changes to refresh the translation and source-linked topics." : "Save your changes to get a fresh back-translation. The previous version is no longer ready for approval.") : message.back_translation || "Your back-translation will appear after processing."}</p></div></div></div>
            <RecordingReference key={`${message.id}:${message.revision}`} message={message} disabled={working || dirty} onSave={async (recordedAt, timezone) => {
              await act(async () => { const result = await api<{job_id: string}>(`/api/messages/${message.id}`, { method: "PATCH", body: JSON.stringify({ revision: message.revision, recorded_at: recordedAt, recording_timezone: timezone }) }); setReviewed(false); setJob(null); setJobId(result.job_id); });
            }}/>
            {message.dates.length > 0 && <div className="date-review"><h3><Clock3 size={17}/> A quick check on dates</h3><p>Relative days, weekdays and incomplete dates need your decision. Confirm a calendar date or leave it undated.</p>{message.dates.map(date => <DateDecision key={`${message.revision}:${date.id}`} date={date} disabled={working || dirty || message.review_state !== "needs_review"} onDecide={value => void decideDate(date, value)}/>)}</div>}
            {readyReview && <label className="review-confirm"><input type="checkbox" checked={reviewed} disabled={working || dirty} onChange={e => setReviewed(e.target.checked)}/><span>I’ve checked the back-translation, names, numbers and dates. This is what I mean to say.</span></label>}
            {inbound && playback && <div className="ready-audio"><div><Volume2 size={20}/><strong>{targetName} AI translation</strong><span>AI-generated voice · check against the original</span></div><audio controls src={playback} aria-label="Reply AI translation"/></div>}
            {message.review_state === "ready" && <div className="ready-audio"><div><CheckCheck size={21}/><strong>Approved {targetName} audio</strong><span>AI-generated voice · version {message.revision}</span></div>{playback ? <audio ref={player} controls src={playback} aria-label={`Approved ${targetName} message`}/> : <p>Loading your approved audio…</p>}<p>Your approved message is saved privately. Create a private voice-card link below to share it.</p></div>}
            <div className="panel-footer"><button className="text-button" disabled={working} onClick={newRecording}><ArrowLeft size={14}/> New voice note</button>{readyReview && <button className="primary-button" disabled={working || dirty || !reviewed || message.dates.some(d => d.status === "pending")} onClick={() => void approve()}><Volume2 size={16}/> Approve & create {targetName} audio</button>}{message.review_state === "ready" && <span className="saved-label"><Check size={15}/> Saved to your family space</span>}</div>
          </section>}

          {!jobId && job && job.state !== "succeeded" && <button className="secondary-button" disabled={busy} onClick={() => void act(async () => {
            if (job.state === "failed") { const result = await api<{job_id: string}>(`/api/jobs/${job.id}/retry`, { method: "POST", body: "{}" }, keyFor(`retry:${job.id}`)); setJobId(result.job_id); }
            else setJobId(job.id);
          })}><RefreshCw size={15}/>{job.state === "failed" ? "Retry processing" : "Resume checking progress"}</button>}


        <div id="conversation-tools"/>
        </div>
      </main>
      <footer className="chat-composer"><button className="icon-button" aria-label="Add family member" onClick={() => session ? setFamilyDialog(true) : setAuthDialog(true)}><Plus size={23}/></button><button className="composer-prompt" disabled={working || recorder.state === 'recording'} onClick={composeNote}><span>Send a little of your day…</span><small>{selected ? `${targetName} translation` : "11 languages available"}</small></button><button className="composer-mic" disabled={working || recorder.state === 'recording'} aria-label="Compose voice note" onClick={composeNote}><Mic size={23}/></button></footer>
    </section>
    <aside className="thread-column"><header className="thread-header"><button className="icon-button mobile-back" aria-label="Back to conversation" onClick={() => setMobileScreen('chat')}><ArrowLeft size={22}/></button><Heart size={20}/><strong>Family Thread</strong><span>FOLLOW UP</span></header>
      {session && selected ? <FamilyTools key={selected.id} family={selected} message={message} refresh={historyRefresh} disabled={working || recorder.state === 'recording'} onSource={id => { requestOpenNote({ id }); setMobileScreen('chat'); }} onDeleted={afterDeletion} onFamily={() => void loadFamilies()} onRefresh={() => setHistoryRefresh(v => v + 1)}/> : <div className="thread-intro"><span className="empty-icon"><Heart size={27}/></span><h2>Remember the little things.</h2><p>When your family replies, their open topics appear here. Pick up the conversation where you left off.</p><div className="thread-example"><span>HOW IT WORKS</span><p>“Ask about the garden.”</p><small>A suggested question, linked to their original voice note.</small></div><p className="thread-footnote"><ShieldCheck size={15}/> You decide what stays open.</p></div>}
    </aside>
    <div className="feedback-stack"><div id="app-feedback"/>{(error || recorder.error) && <div className="feedback-toast tool-error" role="alert"><span>{error || recorder.error}</span><button className="icon-button" aria-label="Dismiss recording error" onClick={() => { setError(''); if (recorder.error) recorder.reset(); }}><X size={16}/></button></div>}</div>
    {authDialog && <AuthDialog onClose={() => setAuthDialog(false)}/>}
    {pendingNote && <Modal title="Open this saved note?" onClose={() => setPendingNote(null)}><p>{dirty ? "Your text changes haven’t been saved. Opening a saved note will discard those changes." : "Your new recording hasn’t been submitted. Opening a saved note will discard that recording."} The saved note itself will stay unchanged.</p><div className="saved-note-confirm"><button className="secondary-button" onClick={() => setPendingNote(null)}>Keep working</button><button className="primary-button" onClick={() => void openSavedNote(pendingNote)}>Open saved note <ArrowRight size={16}/></button></div></Modal>}
    {familyDialog && <FamilyDialog onClose={() => setFamilyDialog(false)} onCreate={async body => {
      const result = await api<FamilyMember>("/api/family", { method: "POST", body: JSON.stringify(body) }, keyFor(`family:${JSON.stringify(body)}`));
      await loadFamilies(); setFamilyId(result.id); setFamilyDialog(false); setMobileScreen('chat');
    }}/>}
    </div>
  </>;
}

function SavedNotes({ items, familyName, activeId, loading, error, disabled, onRefresh, onOpen }: {
  items: Message[]; familyName: string; activeId?: string; loading: boolean; error: string; disabled: boolean;
  onRefresh: () => void; onOpen: (item: Message) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const labels: Record<Message["review_state"], string> = {
    processing: "Processing", needs_review: "Needs review", generating_audio: "Creating audio",
    ready: "Audio ready", failed: "Needs attention", deleting: "Deleting"
  };
  return <section className="saved-notes" aria-labelledby="saved-notes-heading" aria-busy={loading}>
    <div className="saved-notes-heading"><div><p className="eyebrow">PICK UP WHERE YOU LEFT OFF</p><h2 id="saved-notes-heading">Saved voice notes</h2><p className="saved-notes-description">For {familyName} · Reopen a note to review or listen.</p></div><button className="secondary-button saved-notes-refresh" aria-label="Refresh saved notes" disabled={disabled || loading} onClick={onRefresh}><RefreshCw size={15} className={loading ? "spin" : ""}/><span>Refresh</span></button></div>
    {loading ? <p className="saved-notes-feedback" role="status">Loading saved notes…</p>
      : error ? <div className="saved-notes-feedback saved-notes-error" role="alert"><p>We couldn’t load your saved notes. {error}</p><button className="secondary-button" disabled={disabled} onClick={onRefresh}>Try again</button></div>
      : !items.length ? <div className="saved-notes-empty"><Headphones size={24}/><div><strong>No saved notes for {familyName} yet.</strong><p>Record your first update above. It will appear here after you submit it.</p></div></div>
      : <><div className="saved-notes-list">{items.slice(0, expanded ? items.length : 4).map(item => <div className={`voice-bubble ${item.direction}`} key={item.id}><button className={`saved-note ${item.direction} ${activeId === item.id ? "is-current" : ""}`} key={item.id} aria-current={activeId === item.id ? "true" : undefined} disabled={disabled || item.review_state === "deleting"} onClick={() => onOpen(item)}>
        <span className="saved-note-meta"><time dateTime={item.recorded_at}>{new Date(item.recorded_at).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</time><span className={`saved-note-status ${item.review_state === "ready" ? "is-ready" : ""}`}>{labels[item.review_state]}</span></span>
        <strong>{item.transcript?.trim() || "Voice note awaiting transcript"}</strong>
        <span className="saved-note-detail"><span>{item.is_seed ? "Sample data · " : ""}{item.direction === "inbound" ? "Reply · " : ""}{language(item.source_language).name} → {language(item.target_language).name} · Version {item.revision}</span><span>{activeId === item.id ? "Open now" : "Open note"}<ArrowRight size={14}/></span></span>
      </button><div className="bubble-audios"><NoteAudio asset={item.original_asset_id} label="Original"/>{item.translated_asset_id && <NoteAudio asset={item.translated_asset_id} label="AI translation"/>}</div></div>)}</div>{items.length > 4 && <button className="secondary-button saved-notes-more" onClick={() => setExpanded(value => !value)}>{expanded ? "Show fewer notes" : `Show all ${items.length} notes`}</button>}<p className="saved-notes-limit">Your most recent notes, up to 20 per family member.</p></>}
  </section>;
}

function NoteAudio({ asset, label }: { asset: string; label: string }) {
  const [url, setUrl] = useState(''); const [error, setError] = useState(''); const [loading,setLoading] = useState(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  return <div className="bubble-player">{url ? <><small>{label}</small><audio controls src={url} aria-label={`${label} voice note`}/></> : <button disabled={loading} onClick={() => { setLoading(true); setError(''); void audioUrl(asset).then(value => { if (mounted.current) setUrl(value); else URL.revokeObjectURL(value); }).catch(() => { if (mounted.current) setError('Could not load audio. Try again.'); }).finally(() => { if (mounted.current) setLoading(false); }); }}>{loading ? <LoaderCircle size={16} className="spin"/> : <Volume2 size={16}/>} {label}</button>}{error && <span role="alert">{error}</span>}</div>;
}

function DateDecision({ date, disabled, onDecide }: { date: DateExpression; disabled: boolean; onDecide: (value: string | null) => void }) {
  const [value, setValue] = useState(date.resolved_date || "");
  return <div className="date-item"><div><strong>“{date.source_quote}”</strong><span className={`date-status ${date.status}`}>{date.status === "pending" ? "Needs your decision" : date.status === "unresolved" ? "Intentionally left undated" : `Confirmed · ${date.resolved_date}`}</span></div>
    {date.candidate_dates.length > 0 && <p>Possible dates: {date.candidate_dates.join(" or ")}. These are suggestions, not confirmed dates.</p>}
    <div className="date-actions"><input type="date" aria-label={`Confirm date for ${date.source_quote}`} value={value} disabled={disabled} onChange={e => setValue(e.target.value)}/><button className="secondary-button" disabled={disabled || !value} onClick={() => onDecide(value)}>Confirm date</button><button className="text-button" disabled={disabled} onClick={() => onDecide(null)}>Leave undated</button></div></div>;
}

function RecordingReference({ message, disabled, onSave }: { message: Message; disabled: boolean; onSave: (recordedAt: string, timezone: string) => Promise<void> }) {
  const [stamp, setStamp] = useState(message.recorded_at.slice(0, 16));
  const [zone, setZone] = useState(message.recording_timezone);
  return <details className="recording-reference"><summary>Recorded {new Date(message.recorded_at).toLocaleString()} · {message.recording_timezone} <span>Check reference time</span></summary><p>Date suggestions use the recording’s date and timezone. Correct the UTC time or timezone here if needed; this creates a new review version.</p><label>Recording time (UTC)<input type="datetime-local" value={stamp} disabled={disabled} onChange={e => setStamp(e.target.value)}/></label><label>Recording timezone<input value={zone} disabled={disabled} onChange={e => setZone(e.target.value)} placeholder="Asia/Kolkata"/></label><button className="secondary-button" disabled={disabled || !stamp || !zone} onClick={() => void onSave(`${stamp}:00Z`, zone)}>Save reference & review again</button></details>;
}

function AuthDialog({ onClose }: { onClose: () => void }) {
  const [email, setEmail] = useState(""); const [code, setCode] = useState(""); const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  return <Modal title={configured ? "Your family space awaits." : "Connect your family space."} onClose={onClose}>
    {!configured ? <div className="setup-details"><p>Sign-in, private recordings and saved reviews use Supabase. Add your project’s public settings in <code>frontend/.env.local</code>, and its server settings in the root <code>.env</code>.</p><p>The server also needs the database migration and a running processing worker. There’s no guest account or simulated message history.</p><p>See the setup guide in <code>docs/sender-setup.md</code>. Never put a secret or service-role key in frontend settings.</p></div> : <form onSubmit={async e => { e.preventDefault(); setBusy(true); setError(""); try {
      if (!sent) { const { error } = await supabase!.auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo: new URL("/", window.location.origin).href } }); if (error) throw error; setSent(true); }
      else { const { error } = await supabase!.auth.verifyOtp({ email, token: code, type: "email" }); if (error) throw error; onClose(); }
    } catch (e) { setError(errorText(e)); } finally { setBusy(false); } }}><p>We’ll email you a sign-in link or a one-time code. Open the link on this computer, or enter the code below.</p>{sent && <p role="status">Check your email. If it contains a confirmation button, use that button to open BaatCheet. Enter a code here only if your email includes one.</p>}<label className="field-label">Email address<input type="email" autoComplete="email" required value={email} disabled={sent || busy} onChange={e => setEmail(e.target.value)}/></label>{sent && <label className="field-label">Email verification code<input inputMode="numeric" autoComplete="one-time-code" required minLength={6} maxLength={8} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ""))}/></label>}{error && <p role="alert" className="field-error">{error}</p>}<button className="primary-button" disabled={busy}>{busy ? <LoaderCircle className="spin" size={16}/> : null}{sent ? "Open my space" : "Send sign-in email"}<ArrowRight size={16}/></button>{sent && <button type="button" className="text-button" disabled={busy} onClick={() => { setSent(false); setCode(""); }}>Use a different email / resend</button>}</form>}
  </Modal>;
}

function FamilyDialog({ onClose, onCreate }: { onClose: () => void; onCreate: (value: Record<string, string | null>) => Promise<void> }) {
  const [name, setName] = useState(""); const [relation, setRelation] = useState("grandmother"); const [address, setAddress] = useState("");
  const [phone, setPhone] = useState(""); const [nativeLanguage, setNativeLanguage] = useState("hi-IN");
  const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  return <Modal title="Who’s on your mind?" onClose={onClose}><form onSubmit={async e => { e.preventDefault(); setBusy(true); setError(""); try { await onCreate({ name, relationship: relation, form_of_address: address, native_language: nativeLanguage, phone_number: phone.trim() || null }); } catch (e) { setError(errorText(e)); } finally { setBusy(false); } }}><p>Add someone you’d love to hear from. Choose the language they feel at home in.</p><label className="field-label">Their name<input required maxLength={80} value={name} placeholder="e.g. Dadi" onChange={e => setName(e.target.value)}/></label><label className="field-label">Relationship<select value={relation} onChange={e => setRelation(e.target.value)}><option value="grandmother">Grandmother</option><option value="grandfather">Grandfather</option><option value="mother">Mother</option><option value="father">Father</option><option value="sibling">Sibling</option><option value="other">Someone special</option></select></label><label className="field-label">Their language<select value={nativeLanguage} onChange={e => setNativeLanguage(e.target.value)}>{languages.map(l => <option key={l.code} value={l.code}>{l.name} · {l.native}</option>)}</select></label><label className="field-label">What you call them<input required maxLength={80} value={address} placeholder="e.g. Dadi ji" onChange={e => setAddress(e.target.value)}/></label><label className="field-label">Phone number (optional)<input type="tel" maxLength={30} value={phone} onChange={e => setPhone(e.target.value)}/></label>{error && <p className="field-error" role="alert">{error}</p>}<button className="primary-button" disabled={busy}>{busy ? <LoaderCircle className="spin" size={16}/> : <Plus size={16}/>} Add to my people</button></form></Modal>;
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return <dialog ref={ref} className="modal" aria-label={title} onCancel={onClose} onClick={e => { if (e.target === ref.current) onClose(); }}><button className="modal-close icon-button" aria-label="Close dialog" onClick={onClose}><X size={21}/></button><span className="modal-flower"><Flower2 size={30}/></span><h2>{title}</h2>{children}</dialog>;
}
