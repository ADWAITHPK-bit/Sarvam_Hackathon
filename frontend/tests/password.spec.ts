import { test,expect } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import { existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
for(const file of ['../.env','.env.local'])if(existsSync(file))process.loadEnvFile(file);
process.env.PLAYWRIGHT_NO_COPY_PROMPT='1';
test.use({trace:'off',screenshot:'off',video:'off'});

test('real password login, persisted session and own-account password settings without OTP',async({page})=>{
 test.setTimeout(180_000);
 expect(process.env.BAATCHEET_ACCEPTANCE_ALLOW_TEST_USERS).toBe('1');
 const url=process.env.SUPABASE_URL!,secret=process.env.SUPABASE_SECRET_KEY!;
 const admin=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});
 const email=`baatcheet-password-${randomBytes(10).toString('hex')}@example.invalid`;
 const password=randomBytes(24).toString('base64url')+'aA9!';let owner='';let emails=0;
 await page.route('**/auth/v1/otp**',route=>{emails++;return route.abort();});
 async function enterSecret(id:string,value:string){await page.locator(`#${id}`).evaluate((element,value)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(element,value);element.dispatchEvent(new Event('input',{bubbles:true}));},value);}
 try{
  const created=await admin.auth.admin.createUser({email,password,email_confirm:true});
  expect(Boolean(created.error)).toBe(false);owner=created.data.user!.id;
  await page.goto('/');await page.getByRole('button',{name:'Sign in',exact:true}).click();
  const dialog=page.getByRole('dialog');await expect(dialog.getByRole('tab',{name:'Password',exact:true})).toHaveAttribute('aria-selected','true');
  await dialog.getByLabel('Email address',{exact:true}).fill(email);await enterSecret('signin-password','incorrect-example-password');
  await dialog.getByRole('button',{name:'Sign in with password',exact:true}).click();
  await expect(dialog.getByRole('alert')).toContainText('email or password is incorrect');
  await enterSecret('signin-password',password);
  const loaded=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/family'&&r.status()===200);
  await dialog.getByRole('button',{name:'Sign in with password',exact:true}).click();await loaded;
  await expect(page.getByRole('button',{name:'Sign out',exact:true})).toBeVisible();
  await page.reload();await expect(page.getByRole('button',{name:'Sign out',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Password settings',exact:true}).click();
  const settings=page.getByRole('dialog',{name:'Password settings',exact:true});
  const changed=randomBytes(24).toString('base64url')+'bB8!';
  await enterSecret('new-account-password',changed);await enterSecret('confirm-account-password',changed);
  await settings.getByRole('button',{name:'Save password',exact:true}).click();
  await expect(settings.getByRole('status')).toContainText('Password saved');await settings.getByRole('button',{name:'Done',exact:true}).click();
  await page.getByRole('button',{name:'Sign out',exact:true}).click();
  await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await dialog.getByLabel('Email address',{exact:true}).fill(email);await enterSecret('signin-password',changed);
  await dialog.getByRole('button',{name:'Sign in with password',exact:true}).click();
  await expect(page.getByRole('button',{name:'Sign out',exact:true})).toBeVisible();expect(emails).toBe(0);
 }finally{if(owner)expect(Boolean((await admin.auth.admin.deleteUser(owner)).error)).toBe(false);}
});

test('email-limit contract displays guidance and prevents immediate resend',async({page})=>{
 let requests=0;
 await page.route('**/auth/v1/otp**',route=>{requests++;return route.fulfill({status:429,contentType:'application/json',body:JSON.stringify({code:'over_email_send_rate_limit',msg:'Email rate limit exceeded'})});});
 await page.goto('/');await page.getByRole('button',{name:'Sign in',exact:true}).click();
 const dialog=page.getByRole('dialog');await dialog.getByRole('tab',{name:'Email link',exact:true}).click();
 await dialog.getByLabel('Email address',{exact:true}).fill('sample-contract@example.invalid');
 await dialog.getByRole('button',{name:'Send sign-in email',exact:true}).click();
 await expect(dialog.getByRole('alert')).toContainText('Password sign-in does not send an email');
 await expect(dialog.getByRole('button',{name:/Wait \d+s/})).toBeDisabled();
 await dialog.getByRole('tab',{name:'Password',exact:true}).click();
 await expect(dialog.getByRole('button',{name:'Sign in with password',exact:true})).toBeEnabled();expect(requests).toBe(1);
});
