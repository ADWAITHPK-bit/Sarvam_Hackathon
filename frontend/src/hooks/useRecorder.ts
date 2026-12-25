"use client";
import { useCallback, useEffect, useRef, useState } from "react";

export type Recording = { blob: Blob; url: string; recordedAt: string; timezone: string; seconds: number };
export function useRecorder() {
  const [state, setState] = useState<"idle" | "requesting" | "recording" | "ready">("idle");
  const [recording, setRecording] = useState<Recording | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState("");
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const url = useRef<string | null>(null);
  const disposed = useRef(false);
  const generation = useRef(0);

  const release = useCallback(() => {
    if (timer.current) clearInterval(timer.current);
    stream.current?.getTracks().forEach(track => track.stop());
    stream.current = null;
  }, []);
  const reset = useCallback(() => {
    generation.current += 1;
    if (recorder.current?.state === "recording") recorder.current.stop();
    release();
    if (url.current) URL.revokeObjectURL(url.current);
    url.current = null; setRecording(null); setSeconds(0); setState("idle"); setError("");
  }, [release]);
  const stop = useCallback(() => {
    if (recorder.current?.state === "recording") recorder.current.stop();
    release();
  }, [release]);
  const start = useCallback(async () => {
    reset(); setState("requesting");
    const captureGeneration = generation.current;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("Recording isn’t available in this browser. Open BaatCheet in a current browser over HTTPS or localhost."); setState("idle"); return;
    }
    const mime = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find(t => MediaRecorder.isTypeSupported(t));
    if (!mime) { setError("This browser doesn’t support a compatible recording format."); setState("idle"); return; }
    try {
      const media = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (disposed.current || captureGeneration !== generation.current) { media.getTracks().forEach(t => t.stop()); return; }
      stream.current = media;
      const chunks: BlobPart[] = [];
      const capture = new MediaRecorder(media, { mimeType: mime });
      recorder.current = capture;
      const started = new Date();
      capture.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      capture.onerror = () => { if (captureGeneration !== generation.current) return; release(); setError("Recording stopped unexpectedly. Please record again."); setState("idle"); };
      capture.onstop = () => {
        if (disposed.current || captureGeneration !== generation.current) return;
        release();
        const blob = new Blob(chunks, { type: capture.mimeType });
        if (!blob.size) { setError("No audio was captured. Please record again."); setState("idle"); return; }
        url.current = URL.createObjectURL(blob);
        setRecording({ blob, url: url.current, recordedAt: started.toISOString(), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          seconds: (Date.now() - started.getTime()) / 1000 });
        setState("ready");
      };
      // Stop just before 30 seconds so encoder padding does not create overlong uploads.
      // The backend still validates the decoded duration and never trims a recording.
      capture.start(200); setState("recording");
      timer.current = setInterval(() => {
        const elapsed = (Date.now() - started.getTime()) / 1000;
        setSeconds(Math.min(30, Math.floor(elapsed)));
        if (elapsed >= 29) stop();
      }, 100);
    } catch (e) {
      if (disposed.current || captureGeneration !== generation.current) return;
      release(); setState("idle");
      setError(e instanceof DOMException && e.name === "NotAllowedError"
        ? "Microphone access was denied. Allow it in your browser’s site settings, then try again."
        : "We couldn’t open your microphone. Check that it’s connected and try again.");
    }
  }, [reset, release, stop]);
  useEffect(() => { disposed.current = false; return () => { disposed.current = true; release(); if (url.current) URL.revokeObjectURL(url.current); }; }, [release]);
  return { state, recording, seconds, error, start, stop, reset };
}
