'use client';
import { useEffect } from 'react';
export function AudioFocus() {
  useEffect(() => {
    const focus = (event: Event) => {
      if (!(event.target instanceof HTMLAudioElement)) return;
      document.querySelectorAll('audio').forEach(other => { if (other !== event.target) other.pause(); });
    };
    document.addEventListener('play', focus, true);
    return () => document.removeEventListener('play', focus, true);
  }, []);
  return null;
}
