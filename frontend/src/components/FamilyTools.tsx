"use client";
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { language } from '@/lib/languages';
import { Copy, ExternalLink, Phone, RefreshCw, Share2, Trash2, Volume2, X } from 'lucide-react';
import { api, audioUrl } from '@/lib/api';
import type { FamilyMember, Job, Message, Topic, VoiceCard } from '@/lib/types';

export function FamilyTools({ family, message, refresh, disabled, onSource, onDeleted, onFamily, onRefresh }: {
  family: FamilyMember; message: Message | null; refresh: number; disabled: boolean;
  onSource: (id: string) => void; onDeleted: () => void; onFamily: () => void; onRefresh: () => void;
}) {
  const [topics, setTopics] = useState<Topic[]>([]);
  const [portal, setPortal] = useState<HTMLElement | null>(null);
  const [feedbackPortal, setFeedbackPortal] = useState<HTMLElement | null>(null);
  useEffect(() => { setPortal(document.getElementById('conversation-tools')); setFeedbackPortal(document.getElementById('app-feedback')); }, []);
  const [topicsLoading, setTopicsLoading] = useState(true);
  const [cards, setCards] = useState<VoiceCard[]>([]);
  const [link, setLink] = useState('');
  const cardCreationKey = useRef('');
  const [currentCardId, setCurrentCardId] = useState('');
  const [senderName, setSenderName] = useState('Your family');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reload, setReload] = useState(0);
  const [call, setCall] = useState(false);
  const [phone, setPhone] = useState(family.phone_number || '');
  const [editing, setEditing] = useState<Topic | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [cleanup, setCleanup] = useState<Job | null>(null);
  const [cleanupId, setCleanupId] = useState('');
  const [sourceAudio, setSourceAudio] = useState<{id: string; url: string} | null>(null);
  useEffect(() => { let active = true; api<{items: Job[]}>(`/api/family/${family.id}/deletions`).then(r => { if (!active) return; const latest = r.items[0]; if (latest) { setCleanup(latest); if (['queued', 'running'].includes(latest.state)) setCleanupId(latest.id); } }).catch(e => { if (active) setError(e.message); }); return () => { active = false; }; }, [family.id]);
  useEffect(() => { setLink(''); cardCreationKey.current = ''; setCurrentCardId(''); setCards([]); setError(''); setNotice(''); setConfirmDelete(false); }, [message?.id, message?.revision]);
  useEffect(() => { let active = true; setTopicsLoading(true); api<{items: Topic[]}>(`/api/family/${family.id}/topics`).then(r => { if (active) setTopics(previous => r.items.map(item => { const existing = previous.find(t => t.id === item.id); return existing && existing.revision > item.revision ? existing : item; })); }).catch(e => { if (active) setError(e.message); }).finally(() => { if (active) setTopicsLoading(false); }); return () => { active = false; }; }, [family.id, refresh, reload, message?.review_state, message?.revision]);
  useEffect(() => { let active = true; if (message?.direction !== 'outbound' || message.review_state !== 'ready') { setCards([]); return; } api<{items: VoiceCard[]}>(`/api/messages/${message.id}/cards`).then(r => { if (active) setCards(r.items); }).catch(e => { if (active) setError(e.message); }); return () => { active = false; }; }, [message?.id, message?.review_state, message?.revision, reload]);
  useEffect(() => { return () => { if (sourceAudio) URL.revokeObjectURL(sourceAudio.url); }; }, [sourceAudio]);
  useEffect(() => {
    if (!cleanupId) return;
    let active = true; let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try { const next = await api<Job>(`/api/jobs/${cleanupId}`); if (!active) return; setCleanup(next);
        if (next.state === 'succeeded') { setCleanupId(''); setNotice('Message and associated replies/audio deleted.'); setReload(v => v + 1); }
        else if (next.state === 'failed') { setCleanupId(''); setError(next.error?.message || 'Cleanup failed. Retry deletion.'); }
        else timer = setTimeout(poll, 2000);
      } catch (e) { if (active) { setError((e as Error).message); timer = setTimeout(poll, 5000); } }
    }
    void poll(); return () => { active = false; clearTimeout(timer); };
  }, [cleanupId, onDeleted]);
  async function action(fn: () => Promise<void>) { setBusy(true); setError(''); setNotice(''); try { await fn(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); } }
  async function changeTopic(topic: Topic, operation: 'close' | 'reopen', reason = 'followed_up') {
    await action(async () => { const updated = await api<Topic>(`/api/topics/${topic.id}/${operation}`, { method: 'POST', body: JSON.stringify({ revision: topic.revision, ...(operation === 'close' ? { reason } : {}) }) }, crypto.randomUUID()); setTopics(items => items.map(item => item.id === updated.id ? updated : item)); setReload(v => v + 1); onFamily(); });
  }
  const locked = disabled || busy || topicsLoading || Boolean(cleanupId);
  const open = topics.filter(t => t.status === 'open');
  const shareable = message?.direction === 'outbound' && message.review_state === 'ready';
  return <div className="family-tools">
    {feedbackPortal && createPortal(<>{error && <div className="feedback-toast tool-error" role="alert"><span>{error}</span><button className="icon-button" aria-label="Dismiss error" onClick={() => setError('')}><X size={15}/></button></div>}{notice && <div className="feedback-toast tool-notice" role="status"><span>{notice}</span><button className="icon-button" aria-label="Dismiss notification" onClick={() => setNotice('')}><X size={15}/></button></div>}</>, feedbackPortal)}
    {(cleanupId || cleanup?.state === 'failed') && <section className="tool-panel" aria-label="Deletion progress">{cleanupId ? <p role="status">Access blocked. Deleting stored audio…</p> : <><p>Access is blocked, but stored-audio cleanup needs a retry.</p><button className="secondary-button" onClick={() => void action(async () => { const r = await api<{job_id: string}>(`/api/jobs/${cleanup!.id}/retry`, { method: 'POST', body: '{}' }, crypto.randomUUID()); setCleanupId(r.job_id); })}>Retry cleanup</button></>}</section>}
    {portal && shareable && createPortal(<section className="tool-panel" aria-labelledby="share-heading"><h2 id="share-heading">Share this voice note</h2><p>Private card · expires in 7 days. Anyone with the link can listen and reply.</p>
      <label className="tool-field">Your name on the card<input value={senderName} maxLength={80} onChange={e => setSenderName(e.target.value)}/></label>
      <button className="primary-button" disabled={locked || !senderName.trim()} onClick={() => void action(async () => { const result = await api<VoiceCard>(`/api/messages/${message.id}/cards`, { method: 'POST', body: JSON.stringify({ revision: message.revision, sender_name: senderName }) }, cardCreationKey.current || (cardCreationKey.current = crypto.randomUUID())); cardCreationKey.current = ''; setCurrentCardId(result.id); setLink(result.share_url!); setReload(v => v + 1); })}><Share2 size={16}/> Create private link</button>
      {link && <div className="share-link-controls"><label>Private link<input readOnly value={link} onFocus={e => e.target.select()}/></label><div className="tool-actions"><button className="secondary-button" onClick={() => void action(async () => { try { await navigator.clipboard.writeText(link); setNotice('Link copied.'); } catch { setNotice('Select the private link above and copy it manually.'); } })}><Copy size={15}/> Copy link</button><button className="secondary-button" onClick={() => void action(async () => { if (navigator.share) { try { await navigator.share({ title: 'BaatCheet voice card', url: link }); setNotice('Share menu opened.'); } catch (e) { if ((e as Error).name !== 'AbortError') setNotice('Copy the link above to share it.'); } } else setNotice('Copy the private link above and send it to your family member.'); })}><Share2 size={15}/> Share</button><a className="secondary-button" href={link} target="_blank" rel="noreferrer"><ExternalLink size={15}/> Preview recipient card</a></div></div>}
      {cards.map(c => <div className="card-status" key={c.id}><span>{c.id === currentCardId ? 'Current link' : `Link ${c.id.slice(0, 8)}`} · {c.revoked_at ? 'Revoked' : new Date(c.expires_at) <= new Date() ? 'Expired' : 'Active'} · expires {new Date(c.expires_at).toLocaleDateString()}</span>{!c.revoked_at && <button className="text-button" disabled={locked} onClick={() => void action(async () => { await api(`/api/cards/${c.id}`, { method: 'DELETE' }); if (c.id === currentCardId) setLink(''); setReload(v => v + 1); setNotice('Link revoked.'); })}>Revoke link</button>}</div>)}
    </section>, portal)}
    <section className="tool-panel" aria-labelledby="thread-heading"><div className="tool-heading"><div><p className="eyebrow">FOR YOUR NEXT CONVERSATION</p><h2 id="thread-heading">Family Thread <span className="topic-count">{open.length} open</span></h2></div><button className="secondary-button" aria-label="Refresh Family Thread" disabled={locked} onClick={() => { setReload(v => v + 1); onRefresh(); }}><RefreshCw size={16}/></button></div>
      <p>For {family.name}. Suggestions are linked to their original words; you decide what to follow up.</p>
      {topicsLoading && <p role="status">Loading Family Thread…</p>}{!topicsLoading && !topics.length && <p className="thread-empty">No topics yet. Topics appear after a family member sends a reply. Use Refresh to check for new replies.</p>}
      {topics.map(t => <article className={`topic-card ${t.status}`} key={t.id} data-topic-id={t.id}><div className="tool-heading"><h3>{t.title}</h3><span className="saved-note-status">{t.status === 'open' ? 'Open' : t.close_reason === 'dismissed' ? 'Dismissed' : 'Followed up'}</span></div><p className="topic-question">{t.question}</p><blockquote lang={language(t.source_language || family.native_language).locale}>{t.source_quote}</blockquote><p className="quote-translation"><small>AI-generated translation</small>{t.quote_translation}</p><p className="topic-date">{t.date_status === 'confirmed' ? `Confirmed date · ${t.resolved_date}` : t.date_status === 'pending' ? 'Date needs confirmation · no due date set' : 'Intentionally undated / no date set'} · Recorded {new Date(t.recorded_at).toLocaleDateString()}</p>
        {sourceAudio?.id === t.id && <audio controls src={sourceAudio.url} aria-label={`Source audio for ${t.title}`}/>}
        <div className="tool-actions"><button className="secondary-button" disabled={locked} onClick={() => void action(async () => setSourceAudio({ id: t.id, url: await audioUrl(t.original_asset_id) }))}><Volume2 size={15}/> Source audio</button><button className="secondary-button" disabled={locked} onClick={() => onSource(t.source_message_id)}>Open source / dates</button><button className="text-button" disabled={locked} onClick={() => setEditing(t)}>Edit</button>{t.status === 'open' ? <><button className="text-button" disabled={locked} onClick={() => void changeTopic(t, 'close')}>Followed up</button><button className="text-button" disabled={locked} onClick={() => setNotice('Topic kept open. Starting a call never closes it automatically.')}>Keep open</button><button className="text-button" disabled={locked} onClick={() => void changeTopic(t, 'close', 'dismissed')}>Dismiss</button></> : <button className="text-button" disabled={locked} onClick={() => void changeTopic(t, 'reopen')}>Reopen</button>}</div>
      </article>)}
      <button id="before-call" className="primary-button" disabled={locked} onClick={() => setCall(true)}><Phone size={16}/> Before calling {family.name}</button>
    </section>
    {portal && message && createPortal(<section className="tool-panel privacy-panel"><h3>Message privacy</h3><p>Delete this message, its shared cards, related replies, topics and stored audio. Access is blocked immediately; storage cleanup runs in the background.</p>{!confirmDelete ? <button className="secondary-button danger-button" disabled={locked} onClick={() => setConfirmDelete(true)}><Trash2 size={15}/> Delete message</button> : <div className="tool-actions"><button className="secondary-button" onClick={() => setConfirmDelete(false)}>Keep message</button><button className="secondary-button danger-button" disabled={locked} onClick={() => void action(async () => { const result = await api<{job_id: string}>(`/api/messages/${message.id}`, { method: 'DELETE' }, crypto.randomUUID()); setLink(''); setConfirmDelete(false); setCleanup(null); setCleanupId(result.job_id); setSourceAudio(null); onDeleted(); setNotice('Access blocked. Removing stored audio…'); })}>Confirm deletion</button></div>}{cleanupId && <p role="status">Deleting stored audio…</p>}{cleanup?.state === 'failed' && <button className="secondary-button" onClick={() => void action(async () => { const r = await api<{job_id: string}>(`/api/jobs/${cleanup.id}/retry`, { method: 'POST', body: '{}' }, crypto.randomUUID()); setCleanupId(r.job_id); })}>Retry cleanup</button>}</section>, portal)}
    {editing && <ToolModal label="Edit family topic" onClose={() => setEditing(null)}><form className="tool-dialog" onSubmit={e => { e.preventDefault(); void action(async () => { const updated = await api<Topic>(`/api/topics/${editing.id}`, { method: 'PATCH', body: JSON.stringify({ revision: editing.revision, title: editing.title, question: editing.question }) }); setTopics(items => items.map(item => item.id === updated.id ? updated : item)); setEditing(null); setReload(v => v + 1); }); }}><h2>Edit topic</h2>{error && <p role="alert">{error}</p>}<label>Title<input required maxLength={120} value={editing.title} onChange={e => setEditing({ ...editing, title: e.target.value })}/></label><label>Suggested question<textarea required maxLength={300} value={editing.question} onChange={e => setEditing({ ...editing, question: e.target.value })}/></label><p>Original quotes and their translations stay linked to the source.</p><div className="tool-actions"><button type="button" className="secondary-button" onClick={() => setEditing(null)}>Cancel</button><button className="primary-button" disabled={busy}>Save topic</button></div></form></ToolModal>}
    {call && <ToolModal label="Before calling" onClose={() => setCall(false)}><div className="tool-dialog"><button className="icon-button dialog-dismiss" aria-label="Close call preparation" onClick={() => setCall(false)}><X/></button><h2>Before calling {family.name}</h2>{message?.is_seed && <p className="sample-label">Sample data</p>}{error && <p role="alert">{error}</p>}<p>{open.length ? 'A few things you might ask about:' : 'No open topics. A little hello is enough.'}</p>{open.map(t => <div className="call-topic" key={t.id}><strong>{t.question}</strong><p>{t.date_status === 'confirmed' ? t.resolved_date : 'Date not confirmed / undated'}</p></div>)}<label>Phone number (optional)<input type="tel" value={phone} maxLength={30} onChange={e => setPhone(e.target.value)}/></label><button className="secondary-button" disabled={busy} onClick={() => void action(async () => { await api(`/api/family/${family.id}`, { method: 'PUT', body: JSON.stringify({ name: family.name, relationship: family.relationship, form_of_address: family.form_of_address, native_language: family.native_language, phone_number: phone.trim() || null }) }); onFamily(); setNotice('Phone number saved.'); })}>Save phone number</button><p>Call opens your device’s dialer. Topics stay open until you mark them followed up.</p>{phone.trim() && /^[+\d ()-]+$/.test(phone) ? <a className="primary-button" href={`tel:${phone.replace(/[^+\d]/g, '')}`}><Phone size={16}/> Call {family.name}</a> : <p>Add a valid phone number to enable calling.</p>}<button className="text-button" onClick={() => { setCall(false); setNotice('After your call, mark topics Followed up or Keep open below.'); }}>Back to topics</button></div></ToolModal>}
  </div>;
}

function ToolModal({label, onClose, children}: {label: string; onClose: () => void; children: React.ReactNode}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return <dialog ref={ref} className="tool-overlay" aria-label={label} onCancel={onClose} onClick={e => { if (e.target === ref.current) onClose(); }}>{children}</dialog>;
}
