import { test, expect } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
for (const file of ['../.env','.env.local']) if (existsSync(file)) process.loadEnvFile(file);
process.env.PLAYWRIGHT_NO_COPY_PROMPT='1';
test.use({trace:'off',screenshot:'off',video:'off'});

test('real family language selection, chat search and presentation state',async ({page})=>{
  test.setTimeout(180_000);
  expect(process.env.BAATCHEET_ACCEPTANCE_ALLOW_TEST_USERS).toBe('1');
  const url=process.env.SUPABASE_URL!,secret=process.env.SUPABASE_SECRET_KEY!,key=process.env.SUPABASE_PUBLISHABLE_KEY!;
  const admin=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});
  let owner:string|undefined;
  try {
    const generated=await admin.auth.admin.generateLink({type:'magiclink',email:`baatcheet-languages-${crypto.randomUUID()}@example.invalid`});
    expect(generated.error).toBeNull();owner=generated.data.user!.id;
    const verified=await createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}}).auth.verifyOtp({token_hash:generated.data.properties!.hashed_token,type:'email'});
    expect(verified.error).toBeNull();
    await page.addInitScript(({key,session})=>localStorage.setItem(key,JSON.stringify(session)),{key:`sb-${new URL(url).hostname.split('.')[0]}-auth-token`,session:verified.data.session});
    await page.setViewportSize({width:1540,height:980});await page.goto('/');
    await expect(page.getByRole('button',{name:'Sign out',exact:true})).toBeVisible();
    for (const [name,code] of [['Sample Amma','ml-IN'],['Sample Appa','ta-IN']]) {
      await page.getByRole('button',{name:'Add a family member',exact:true}).click();
      const form=page.getByRole('dialog');
      await expect(form.getByLabel('Their language')).toBeVisible();
      expect(await form.getByLabel('Their language').locator('option').count()).toBe(11);
      await form.getByLabel('Their name').fill(name);await form.getByLabel('What you call them').fill(name);
      await form.getByLabel('Their language').selectOption(code);
      await form.getByRole('button',{name:'Add to my people'}).click();
      await expect(form).not.toBeVisible({timeout:60_000});
    }
    const appa=page.locator('.person').filter({hasText:'Sample Appa'});await expect(appa).toContainText('தமிழ்');
    await page.getByLabel('Search family').fill('Malayalam');
    await expect(page.locator('.person')).toHaveCount(1);await page.locator('.person').click();
    await page.getByLabel('Search family').fill('');
    await expect(page.locator('.chat-contact')).toContainText('Malayalam');
    const recordingLanguage=page.getByRole('combobox',{name:'Recording language'});
    expect(await recordingLanguage.locator('option').count()).toBe(12);await recordingLanguage.selectOption('kn-IN');
    await page.getByRole('button',{name:'Mobile',exact:true}).click();
    await expect(page.locator('.chat-contact')).toContainText('Sample Amma');await expect(recordingLanguage).toHaveValue('kn-IN');
    await page.getByRole('button',{name:'Back to chats',exact:true}).click();
    await expect(page.locator('.sidebar')).toBeVisible();await appa.click();
    await expect(page.locator('.chat-contact')).toContainText('Tamil');await expect(recordingLanguage).toHaveValue('kn-IN');
    await page.getByRole('button',{name:'Show Family Thread',exact:true}).click();
    await expect(page.locator('.thread-column')).toBeVisible();await expect(page.locator('.conversation')).not.toBeVisible();
    await page.getByRole('button',{name:'Back to conversation',exact:true}).click();
    await page.getByRole('button',{name:'Desktop',exact:true}).click();
    await expect(page.locator('.chat-contact')).toContainText('Sample Appa');await expect(recordingLanguage).toHaveValue('kn-IN');
    await page.setViewportSize({width:390,height:844});
    await expect(page.locator('.preview-toolbar')).not.toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  } finally {
    if(owner){expect((await admin.from('family_members').delete().eq('owner_id',owner)).error).toBeNull();expect((await admin.auth.admin.deleteUser(owner)).error).toBeNull();}
  }
});
