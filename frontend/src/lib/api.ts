import { supabase } from "./supabase";

// Public deployments use the same origin. A local development override remains
// available without putting a private backend address in the browser bundle.
const base = process.env.NEXT_PUBLIC_API_BASE_URL ?? "";

export class ApiError extends Error {
  constructor(public code: string, message: string, public retryable = false) { super(message); }
}

export async function api<T>(path: string, init: RequestInit = {}, key?: string): Promise<T> {
  const { data } = supabase ? await supabase.auth.getSession() : { data: { session: null } };
  if (!data.session) throw new ApiError("AUTH_REQUIRED", "Sign in to continue.");
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${data.session.access_token}`);
  if (init.body && !(init.body instanceof FormData)) headers.set("Content-Type", "application/json");
  if (key) headers.set("Idempotency-Key", key);
  let result: Response;
  try { result = await fetch(`${base}${path}`, { ...init, headers, cache: "no-store" }); }
  catch { throw new ApiError("NETWORK_ERROR", "Couldn’t connect. Your recording is still here; try again.", true); }
  if (!result.ok) {
    const payload = await result.json().catch(() => null);
    throw new ApiError(payload?.error?.code || "REQUEST_FAILED", payload?.error?.message || "That didn’t work. Please try again.", payload?.error?.retryable);
  }
  if (result.status === 204) return undefined as T;
  return result.json() as Promise<T>;
}

export async function mediaUrl(asset: string): Promise<string> {
  const { data } = await supabase!.auth.getSession();
  if (!data.session) throw new ApiError("AUTH_REQUIRED", "Sign in to hear this recording.");
  const response = await fetch(`${base}/api/media/${asset}`, {
    headers: { Authorization: `Bearer ${data.session.access_token}` }, cache: "no-store"
  });
  if (!response.ok) throw new ApiError("PLAYBACK_FAILED", "We couldn’t load this media. Please try again.", true);
  return URL.createObjectURL(await response.blob());
}

export const audioUrl = mediaUrl;
