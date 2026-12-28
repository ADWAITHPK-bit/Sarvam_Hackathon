import {test,expect} from '@playwright/test';
import {createClient} from '@supabase/supabase-js';
import {existsSync} from 'node:fs';
for(const f of ['../.env','.env.local']) if(existsSync(f))process.loadEnvFile(f);
process.env.PLAYWRIGHT_NO_COPY_PROMPT='1';test.use({trace:'off'});
test('isolated sharing UI contract: reopen and controlled refresh failure',async({page})=>{
 const runtimeErrors:string[]=[];page.on('pageerror',error=>runtimeErrors.push(error.name));
 const url=process.env.SUPABASE_URL!,admin=createClient(url,process.env.SUPABASE_SECRET_KEY!,{auth:{persistSession:false}});let owner='';
 try{
 const generated=await admin.auth.admin.generateLink({type:'magiclink',email:`sample-sharing-${crypto.randomUUID()}@example.invalid`});owner=generated.data.user!.id;
 const verified=await createClient(url,process.env.SUPABASE_PUBLISHABLE_KEY!,{auth:{persistSession:false}}).auth.verifyOtp({token_hash:generated.data.properties!.hashed_token,type:'email'});
 await page.addInitScript(({key,session})=>localStorage.setItem(key,JSON.stringify(session)),{key:`sb-${new URL(url).hostname.split('.')[0]}-auth-token`,session:verified.data.session});
 let failedRefresh=false;
 const family={id:'sample-family',name:'Sample family',relationship:'grandmother',native_language:'hi-IN',form_of_address:'Dadi',phone_number:null};
 const message={id:'sample-message',family_member_id:family.id,revision:2,direction:'outbound',review_state:'ready',transcript:'Sample words',target_text:'नमस्ते',back_translation:'Hello',source_language:'en-IN',target_language:'hi-IN',back_translation_language:'en-IN',recorded_at:new Date().toISOString(),recording_timezone:'Asia/Kolkata',dates:[],original_asset_id:null,translated_asset_id:null,is_seed:true,current_job_id:null};
 await page.route('**/api/**',async route=>{const p=new URL(route.request().url()).pathname;if(failedRefresh){await route.abort('internetdisconnected');return;}let body:any={items:[]};if(p==='/api/family')body={items:[family]};else if(p.endsWith('/messages'))body={items:[message]};else if(p.endsWith('/cards')&&route.request().method()==='POST')body={id:'sample-card',share_url:'https://example.invalid/card#sample-ui-capability',expires_at:new Date().toISOString()};else if(p==='/api/messages/sample-message')body=message;await route.fulfill({status:p.endsWith('/cards')&&route.request().method()==='POST'?201:200,contentType:'application/json',body:JSON.stringify(body)});});
 await page.setViewportSize({width:390,height:844});await page.goto('/');await page.locator('.person').click();
 const saved=page.locator('.saved-note');await saved.click();await page.getByRole('button',{name:'New voice note',exact:true}).click();await saved.click();
 failedRefresh=true;await page.getByRole('button',{name:'Refresh saved notes',exact:true}).click();await expect(page.getByRole('region',{name:'Saved voice notes'}).getByRole('alert')).toBeVisible();failedRefresh=false;await page.getByRole('region',{name:'Saved voice notes'}).getByRole('button',{name:'Try again',exact:true}).click();await expect(saved).toBeVisible();
 await page.getByLabel('Your name on the card').fill('Sample person');await page.getByRole('button',{name:'Create private link',exact:true}).click();

 await expect(page.getByLabel('Private link',{exact:true})).toBeVisible();
 expect(runtimeErrors).toEqual([]);expect(await page.locator('#conversation-tools').evaluate(element=>element.isConnected)).toBe(true);
 }finally{if(owner)await admin.auth.admin.deleteUser(owner);}
});
