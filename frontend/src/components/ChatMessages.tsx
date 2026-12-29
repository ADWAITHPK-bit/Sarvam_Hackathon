"use client";

import { useEffect, useRef, useState } from 'react';
import { Copy, ExternalLink, ImagePlus, LoaderCircle, Mic, Send, Share2, Trash2, X } from 'lucide-react';
import { api, mediaUrl } from '@/lib/api';
import type { ChatItem, Job, VoiceCard } from '@/lib/types';

function Photo({ asset }: { asset: string }) {
  const [url, setUrl] = useState('');
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    let objectUrl = '';
    setUrl(''); setError(false);
    mediaUrl(asset).then(value => {
      objectUrl = value;
      if (active) setUrl(value); else URL.revokeObjectURL(value);
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [asset, attempt]);
  if (error) return <button className="text-button" onClick={() => setAttempt(v => v + 1)}>Retry photo</button>;
  return url ? <img className="chat-photo" src={url} alt="Shared family photo"/> : <p role="status">Loading photo…</p>;
}

export function ChatHistory({ familyId, refresh, onRefresh }: { familyId: string; refresh: number; onRefresh: () => void }) {
  const [items, setItems] = useState<ChatItem[]>([]);
  const [error, setError] = useState('');
  const [sharing, setSharing] = useState<ChatItem | null>(null);
  const [link, setLink] = useState('');
  const [currentCard, setCurrentCard] = useState('');
  const [cards, setCards] = useState<VoiceCard[]>([]);
  const [sender, setSender] = useState('Your family');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const shareKey = useRef('');
  useEffect(() => {
    let active = true;
    setItems([]); setError('');
    if (familyId) api<{items: ChatItem[]}>('/api/family/' + familyId + '/chat-items')
      .then(result => { if (active) setItems(result.items); })
      .catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [familyId, refresh]);
  useEffect(() => { if (sharing) dialog.current?.showModal(); }, [sharing]);
  useEffect(() => {
    let active = true;
    setCards([]);
    if (sharing) api<{items: VoiceCard[]}>('/api/messages/' + sharing.id + '/cards')
      .then(result => { if (active) setCards(result.items); })
      .catch(e => { if (active) setNotice(e.message); });
    return () => { active = false; };
  }, [sharing, link]);
  function close() { setSharing(null); setLink(''); setCurrentCard(''); setNotice(''); shareKey.current = ''; }
  async function createLink() {
    if (!sharing) return;
    setBusy(true); setNotice('');
    try {
      shareKey.current ||= crypto.randomUUID();
      const card = await api<VoiceCard>('/api/messages/' + sharing.id + '/cards', {
        method: 'POST', body: JSON.stringify({ revision: 1, sender_name: sender.trim() })
      }, shareKey.current);
      setLink(card.share_url || ''); setCurrentCard(card.id); shareKey.current = '';
    } catch (e) { setNotice((e as Error).message); } finally { setBusy(false); }
  }
  async function remove(item: ChatItem) {
    if (!window.confirm('Delete this message and its shared links?')) return;
    setBusy(true); setError('');
    try {
      const result = await api<{job_id: string}>('/api/messages/' + item.id, { method: 'DELETE' }, crypto.randomUUID());
      for (let i = 0; i < 60; i++) {
        const job = await api<Job>('/api/jobs/' + result.job_id);
        if (job.state === 'succeeded') { onRefresh(); return; }
        if (job.state === 'failed') throw new Error(job.error?.message || 'Deletion needs a retry.');
        await new Promise(resolve => setTimeout(resolve, 2000));
      }
      throw new Error('Deletion is still processing. Refresh the conversation shortly.');
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  if (!familyId) return null;
  return <>
    {error && <p className="field-error" role="alert">{error} <button className="text-button" onClick={onRefresh}>Refresh</button></p>}
    {items.length > 0 && <section className="chat-items" aria-label="Text and photo messages">
      {[...items].reverse().map(item => <article key={item.id} className={'chat-item ' + item.direction}>
        {item.original_asset_id && <Photo asset={item.original_asset_id}/>}
        {item.text && <p>{item.text}</p>}
        <div className="chat-item-meta"><time>{new Date(item.recorded_at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</time>
          <span>{item.direction === 'inbound' ? 'Reply' : item.kind === 'photo' ? 'Photo' : 'Text'}</span>
          {item.direction === 'outbound' && <button disabled={busy} onClick={() => { setLink(''); setNotice(''); setSharing(item); }}><Share2 size={13}/> Share</button>}
          <button disabled={busy} aria-label="Delete message" onClick={() => void remove(item)}><Trash2 size={13}/></button>
        </div>
      </article>)}
    </section>}
    {sharing && <dialog ref={dialog} className="chat-share-dialog" onCancel={close}>
      <button className="icon-button" aria-label="Close sharing" onClick={close}><X size={20}/></button>
      <h2>Share message</h2><p>Create a private link that expires in seven days.</p>
      {!link && <><label>Your name on the card<input value={sender} maxLength={80} onChange={e => { setSender(e.target.value); shareKey.current = ''; }}/></label>
      <button className="primary-button" disabled={busy || !sender.trim()} onClick={() => void createLink()}>Create private link</button></>}
      {link && <><input readOnly value={link} aria-label="Private message link" onFocus={e => e.target.select()}/>
        <div className="tool-actions"><button className="secondary-button" onClick={() => { navigator.clipboard.writeText(link).then(() => setNotice('Link copied.')).catch(() => setNotice('Select and copy the link above.')); }}><Copy size={15}/> Copy link</button>
        <a className="secondary-button" href={link} target="_blank" rel="noreferrer"><ExternalLink size={15}/> Preview</a>
        {typeof navigator !== 'undefined' && !!navigator.share && <button className="secondary-button" onClick={() => void navigator.share({ url: link, title: 'BaatCheet message' }).catch(() => {})}><Share2 size={15}/> Share</button>}</div></>}
      {cards.map(card => <div className="card-status" key={card.id}>
        <span>Link · {card.revoked_at ? 'Revoked' : new Date(card.expires_at) <= new Date() ? 'Expired' : 'Active'}</span>
        {!card.revoked_at && <button className="text-button" disabled={busy} onClick={async () => {
          setBusy(true);
          try {
            await api('/api/cards/' + card.id, { method: 'DELETE' });
            setCards(all => all.map(item => item.id === card.id ? { ...item, revoked_at: new Date().toISOString() } : item));
            if (currentCard === card.id) { setLink(''); setCurrentCard(''); }
            setNotice('Link revoked.');
          } catch (e) { setNotice((e as Error).message); } finally { setBusy(false); }
        }}>Revoke</button>}
      </div>)}
      {notice && <p role="status">{notice}</p>}
    </dialog>}
  </>;
}

export function ChatComposer({ familyId, disabled, onSent, onVoice }: {
  familyId: string; disabled: boolean; onSent: () => void; onVoice: () => void;
}) {
  const [drafts, setDrafts] = useState<Record<string, { text: string; photo: File | null }>>({});
  const [preview, setPreview] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const retryKey = useRef('');
  const draft = drafts[familyId] || { text: '', photo: null };
  function update(value: Partial<typeof draft>) {
    setDrafts(all => ({ ...all, [familyId]: { ...draft, ...value } }));
    retryKey.current = ''; setError('');
  }
  useEffect(() => {
    if (!draft.photo) { setPreview(''); return; }
    const url = URL.createObjectURL(draft.photo); setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [draft.photo]);
  async function send() {
    if (!familyId || busy || (!draft.text.trim() && !draft.photo)) return;
    setBusy(true); setError('');
    const form = new FormData();
    form.append('metadata', JSON.stringify({ family_member_id: familyId, text: draft.text.trim() }));
    if (draft.photo) form.append('photo', draft.photo);
    try {
      retryKey.current ||= crypto.randomUUID();
      await api('/api/chat-items', { method: 'POST', body: form }, retryKey.current);
      update({ text: '', photo: null }); onSent();
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  return <footer className="chat-composer text-composer">
    {error && <p className="composer-error" role="alert">{error}</p>}
    {preview && <div className="composer-preview"><img src={preview} alt="Photo to send"/><span>{draft.photo?.name}</span><button className="icon-button" aria-label="Remove photo" onClick={() => update({ photo: null })}><X size={17}/></button></div>}
    <form onSubmit={e => { e.preventDefault(); void send(); }}>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e => {
        const file = e.target.files?.[0]; e.target.value = '';
        if (!file) return;
        if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
          setError('Choose a JPEG, PNG or WebP photo under 5 MB.'); return;
        }
        update({ photo: file });
      }}/>
      <button type="button" className="icon-button" aria-label="Attach photo" disabled={disabled || busy || !familyId} onClick={() => input.current?.click()}><ImagePlus size={22}/></button>
      <input className="chat-text-input" aria-label="Type a message" placeholder="Type a message…" maxLength={2000} value={draft.text} disabled={disabled || busy || !familyId} onChange={e => update({ text: e.target.value })}/>
      {Boolean(draft.text.trim() || draft.photo) && <button className="composer-mic" aria-label="Send message" disabled={disabled || busy || !familyId}>{busy ? <LoaderCircle className="spin" size={21}/> : <Send size={21}/>}</button>}
      <button type="button" className="composer-mic" aria-label="Compose voice note" disabled={disabled || busy} onClick={onVoice}><Mic size={23}/></button>
    </form>
    <small>Text and photos are shared as written. Voice notes include translation.</small>
  </footer>;
}
