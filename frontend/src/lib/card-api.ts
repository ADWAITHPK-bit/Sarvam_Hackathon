const base = process.env.NEXT_PUBLIC_API_BASE_URL ?? '';
export class CardError extends Error {
  constructor(public code: string, message: string) { super(message); }
}
export async function cardRequest<T>(token: string, path: string, init: RequestInit = {}, key?: string): Promise<T> {
  const headers = new Headers(init.headers); headers.set('X-Card-Token', token);
  if (key) headers.set('Idempotency-Key', key);
  if (init.body && !(init.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  let response: Response;
  try { response = await fetch(`${base}${path}`, { ...init, headers, cache: 'no-store', referrerPolicy: 'no-referrer' }); }
  catch { throw new CardError('NETWORK_ERROR', 'Request failed.'); }
  if (!response.ok) { const result = await response.json().catch(() => null); throw new CardError(result?.error?.code || 'REQUEST_FAILED', 'Request failed.'); }
  if (path.startsWith('/api/media/')) return URL.createObjectURL(await response.blob()) as T;
  return response.json();
}
