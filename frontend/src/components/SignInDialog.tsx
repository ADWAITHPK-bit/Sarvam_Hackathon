"use client";
import { useEffect, useRef, useState } from 'react';
import { KeyRound, LoaderCircle, X } from 'lucide-react';
import { configured, supabase } from '@/lib/supabase';

function authError(error: unknown) {
  const code = (error as {code?: string})?.code;
  const message = error instanceof Error ? error.message : '';
  if (code === 'invalid_credentials') return 'The email or password is incorrect. If you previously used email links, sign in with a link once and set a password in Password settings.';
  if (code === 'email_not_confirmed') return 'Confirm this account’s email before using password sign-in.';
  if (code === 'over_email_send_rate_limit' || /email rate limit/i.test(message)) return 'Supabase has reached this project’s email limit. Password sign-in does not send an email. Wait for the email limit to reset if you need a new link.';
  if ((error as {status?: number})?.status === 429) return 'Too many sign-in attempts. Please wait before trying again.';
  if (code === 'reauthentication_needed') return 'Sign in again before changing your password.';
  return error instanceof Error ? error.message : 'Sign-in could not finish. Please try again.';
}

function Dialog({title,onClose,children}:{title:string;onClose:()=>void;children:React.ReactNode}) {
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{ref.current?.showModal();},[]);
  return <dialog ref={ref} className="modal" aria-label={title} onCancel={onClose} onClick={e=>{if(e.target===ref.current)onClose();}}><button className="modal-close icon-button" aria-label="Close dialog" onClick={onClose}><X size={21}/></button><span className="modal-flower"><KeyRound size={28}/></span><h2>{title}</h2>{children}</dialog>;
}

export function SignInDialog({onClose}:{onClose:()=>void}) {
  const [method,setMethod]=useState<'password'|'email'>('password');
  const [email,setEmail]=useState('');const [password,setPassword]=useState('');const [code,setCode]=useState('');
  const [sent,setSent]=useState(false);const [busy,setBusy]=useState(false);const [error,setError]=useState('');
  const [cooldown,setCooldown]=useState(0);
  useEffect(()=>{if(!cooldown)return;const timer=setTimeout(()=>setCooldown(n=>Math.max(0,n-1)),1000);return()=>clearTimeout(timer);},[cooldown]);
  function choose(next:'password'|'email'){setMethod(next);setError('');setPassword('');setCode('');setSent(false);}
  async function submit(e:React.FormEvent) {
    e.preventDefault();if(busy||(!sent&&method==='email'&&cooldown))return;
    setBusy(true);setError('');
    try {
      if(method==='password') {
        const result=await supabase!.auth.signInWithPassword({email:email.trim(),password});
        if(result.error)throw result.error;setPassword('');onClose();
      } else if(!sent) {
        const result=await supabase!.auth.signInWithOtp({email:email.trim(),options:{shouldCreateUser:true,emailRedirectTo:new URL('/',window.location.origin).href}});
        if(result.error){setCooldown(60);throw result.error;}
        setSent(true);setCooldown(60);
      } else {
        const result=await supabase!.auth.verifyOtp({email:email.trim(),token:code,type:'email'});
        if(result.error)throw result.error;setCode('');onClose();
      }
    }catch(e){setError(authError(e));}finally{setBusy(false);}
  }
  return <Dialog title="Your family space awaits." onClose={onClose}>
    {!configured?<p>Configure the app’s public Supabase settings before signing in. See the sender setup guide.</p>:<>
      <div className="auth-methods" role="tablist" aria-label="Sign-in method"><button role="tab" aria-selected={method==='password'} disabled={busy} onClick={()=>choose('password')}>Password</button><button role="tab" aria-selected={method==='email'} disabled={busy} onClick={()=>choose('email')}>Email link</button></div>
      <form onSubmit={e=>void submit(e)}>
        <p>{method==='password'?'Sign in with your email and password. No sign-in email is sent.':'We’ll email you a sign-in link or a one-time code. Open the link on this computer, or enter the code below.'}</p>
        {method==='password'&&<p>Previously used an email link? Sign in once with Email link, then open Password settings in your family list to set a password.</p>}
        {sent&&<p role="status">Check your email. If it contains a confirmation button, use that button to open BaatCheet. Enter a code here only if your email includes one.</p>}
        <label className="field-label">Email address<input type="email" autoComplete="email" required value={email} disabled={sent||busy} onChange={e=>setEmail(e.target.value)}/></label>
        {method==='password'&&<label className="field-label">Password<input id="signin-password" type="password" autoComplete="current-password" required maxLength={128} value={password} disabled={busy} onChange={e=>setPassword(e.target.value)}/></label>}
        {sent&&<label className="field-label">Email verification code<input inputMode="numeric" autoComplete="one-time-code" required minLength={6} maxLength={8} value={code} disabled={busy} onChange={e=>setCode(e.target.value.replace(/\D/g,''))}/></label>}
        {error&&<p role="alert" className="field-error">{error}</p>}
        <button className="primary-button" disabled={busy||(method==='email'&&!sent&&cooldown>0)}>{busy&&<LoaderCircle className="spin" size={16}/>} {method==='password'?'Sign in with password':sent?'Open my space':cooldown?`Wait ${cooldown}s before requesting another email`:'Send sign-in email'}</button>
        {sent&&<button type="button" className="text-button" disabled={busy} onClick={()=>{setSent(false);setCode('');}}>Use a different email / resend</button>}
      </form>
    </>}
  </Dialog>;
}

export function PasswordDialog({onClose}:{onClose:()=>void}) {
  const [password,setPassword]=useState('');const [confirmation,setConfirmation]=useState('');
  const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [saved,setSaved]=useState(false);
  return <Dialog title="Password settings" onClose={onClose}>{saved?<><p role="status">Password saved. Next time, choose Password to sign in without requesting an email.</p><button className="primary-button" onClick={onClose}>Done</button></>:<form onSubmit={async e=>{e.preventDefault();if(password!==confirmation){setError('The passwords do not match.');return;}setBusy(true);setError('');try{const result=await supabase!.auth.updateUser({password});if(result.error)throw result.error;setPassword('');setConfirmation('');setSaved(true);}catch(e){setError(authError(e));}finally{setBusy(false);}}}>
    <p>Set a password for your current account. Use at least 12 characters.</p>
    <label className="field-label">New password<input id="new-account-password" type="password" autoComplete="new-password" required minLength={12} maxLength={128} value={password} disabled={busy} onChange={e=>setPassword(e.target.value)}/></label>
    <label className="field-label">Confirm password<input id="confirm-account-password" type="password" autoComplete="new-password" required minLength={12} maxLength={128} value={confirmation} disabled={busy} onChange={e=>setConfirmation(e.target.value)}/></label>
    {error&&<p className="field-error" role="alert">{error}</p>}
    <button className="primary-button" disabled={busy}>{busy?<LoaderCircle className="spin" size={16}/>:<KeyRound size={16}/>} Save password</button>
  </form>}</Dialog>;
}
