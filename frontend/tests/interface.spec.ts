import { test, expect } from '@playwright/test';

test('chat-style desktop, protected compose and accessible sign-in', async ({page}) => {
  await page.setViewportSize({width:1440,height:950});
  await page.goto('/');
  await expect(page.getByRole('heading',{name:'Same family. Every language.'})).toBeVisible();
  await expect(page.getByText('11 languages',{exact:true})).toBeVisible();
  await expect(page.locator('.thread-column')).toBeVisible();
  await expect(page.locator('.saved-note')).toHaveCount(0);
  await page.getByRole('button',{name:'Compose voice note',exact:true}).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).not.toBeVisible();
});

test('phone layout uses one screen and hides the presentation switch',async ({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto('/');
  await expect(page.getByRole('button',{name:'Sign in to get started',exact:true})).toBeVisible();
  await expect(page.locator('.preview-toolbar')).not.toBeVisible();
  await expect(page.locator('.conversation')).not.toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.getByRole('button',{name:'Sign in to get started',exact:true}).click();
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('desktop presentation switch displays a centred phone and restores desktop',async ({page})=>{
  await page.setViewportSize({width:1440,height:950});await page.goto('/');
  await page.getByRole('button',{name:'Mobile',exact:true}).click();
  await expect(page.locator('.app-shell')).toHaveClass(/mobile-preview/);
  await expect(page.locator('.conversation')).not.toBeVisible();
  expect(await page.locator('.app-shell').evaluate(e=>e.getBoundingClientRect().width)).toBeLessThanOrEqual(430);
  await page.getByRole('button',{name:'Desktop',exact:true}).click();
  await expect(page.locator('.conversation')).toBeVisible();
});
