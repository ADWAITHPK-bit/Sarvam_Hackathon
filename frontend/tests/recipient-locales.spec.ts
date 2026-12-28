import { test, expect } from '@playwright/test';
import { languages } from '../src/lib/languages';
import { recipientCopy } from '../src/lib/recipient-copy';

// Explicit recipient-document contract stubs. These checks verify localized UI
// and actual static WAV files, not authenticated API/worker/model integration.
test.use({trace:'off',screenshot:'off',video:'off'});
for(const item of languages) {
  test(`recipient locale contract stub: ${item.name}, spoken asset and revoked state`,async ({page,request})=>{
    const copy=recipientCopy(item.code).text;let revoked=false;
    await page.route('**/api/card',route=>route.fulfill({status:revoked?410:200,contentType:'application/json',body:JSON.stringify(revoked?{error:{code:'CARD_REVOKED'}}:{card_id:'sample-ui-contract',sender_name:'Sample family',language:item.code,original_asset_id:'unused-sample-original',translated_asset_id:'unused-sample-translation',is_seed:true})}));
    // Open the complete synthetic link as a recipient would. Mutating the hash
    // after an empty-card navigation can race with initial client hydration.
    await page.setViewportSize({width:390,height:844});await page.goto('/card#sample-ui-contract-capability');
    await expect(page.getByRole('button',{name:copy.play,exact:true})).toBeVisible();
    await expect(page.locator('main')).toHaveAttribute('lang',item.locale);
    await expect(page.getByText('Sample data',{exact:true})).toBeVisible();
    await expect(page.locator('.preview-toolbar')).toHaveCount(0);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    const wav=await request.get(`/prompts/${item.code.split('-')[0]}/listen.wav`);
    expect(wav.status()).toBe(200);expect((await wav.body()).subarray(0,4).toString()).toBe('RIFF');
    revoked=true;await page.reload();
    await expect(page.getByRole('heading',{name:copy.unavailable,exact:true})).toBeVisible();
    expect(await page.evaluate(()=>sessionStorage.getItem('baatcheet.cardToken'))).toBeNull();
  });
}
