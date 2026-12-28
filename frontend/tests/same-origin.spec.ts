import { test, expect } from '@playwright/test';
test.use({ trace: 'off', screenshot: 'off', video: 'off' });

// Real read-only calls through Next's frontend /api rewrite, with no request
// stubs, authentication tokens, synthetic accounts or billable language jobs.
test('same-origin frontend API proxy reaches the real backend health route', async ({ request }) => {
  const response = await request.get('/api/health');
  expect(response.status()).toBe(200);
  const document = await response.json();
  expect(Object.keys(document).sort()).toEqual(['configured', 'status']);
  expect(document.status).toBe('ok');
  expect(typeof document.configured).toBe('boolean');
  expect(response.headers()['content-type']).toContain('application/json');
  // Referrer policy belongs to the served document; an upstream JSON response
  // need not carry the frontend document's browser-navigation policy header.
  const frontend = await request.get('/');
  expect(frontend.headers()['referrer-policy']).toBe('no-referrer');
});

test('same-origin proxy preserves anonymous access guards and JSON errors', async ({ request }) => {
  for (const path of ['/api/family', '/api/card', '/api/media/00000000-0000-0000-0000-000000000001']) {
    const response = await request.get(path);
    expect(response.status()).toBe(401);
    const document = await response.json();
    expect(document.error?.code).toBeTruthy();
    expect(response.headers()['content-type']).toContain('application/json');
  }
  const upload = await request.post('/api/messages', { data: {} });
  expect(upload.status()).toBe(401);
  expect((await upload.json()).error?.code).toBe('AUTH_REQUIRED');
});
