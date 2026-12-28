import {createRequire} from 'node:module'; const {chromium,firefox,webkit}=createRequire(import.meta.url)('playwright')
import assert from 'node:assert/strict'
const base='http://127.0.0.1:8011'
for(const engine of [chromium,firefox,webkit]){
 let browser
 try{browser=await engine.launch({args:engine.name()==='chromium'?['--no-sandbox']:[],...(engine.name()==='chromium'&&process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})})}catch(e){if(process.env.CI)throw e;console.log('UNAVAILABLE',engine.name(),e.message.split('\n')[0]);continue}
 try{
 for(const width of [375,1440]){
  const page=await browser.newPage({viewport:{width,height:900}})
  const errors=[];page.on('pageerror',e=>errors.push(e.message))
  await page.goto(base);await page.locator('#ask').waitFor()
  await page.locator('#sign').click();assert(await page.locator('#account').isVisible())
  await page.locator('#close').click()
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
  await page.screenshot({path:'concierge-'+engine.name()+'-'+width+'.png'})
  await page.locator('#ask').fill('Show something spicy under ₹300 in 45 minutes')
  await page.locator('#prompt button[type=submit]').click();await page.locator('.engine-note').waitFor()
  assert.match(await page.locator('.engine-note').innerText(),/Local assistant\s*·\s*commerce checks/)
  await page.screenshot({path:'genie-'+engine.name()+'-'+width+'.png'})
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
  await page.goto(base+'/studio');await page.locator('#tools button').first().waitFor();await page.locator('#run').click();await page.locator('#timing').filter({hasText:'Tool returned'}).waitFor()
  await page.locator('[data-trap="0"]').click();await page.locator('#trapResult').filter({hasText:'PASS'}).waitFor()
  await page.screenshot({path:'studio-'+engine.name()+'-'+width+'.png'})
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
  await page.goto(base+'/group');await page.locator('#create').click();await page.locator('#menu [data-add]').first().waitFor()
  await page.locator('#menu [data-add]').first().click();await page.locator('#shared [data-remove]').first().waitFor()
  await page.locator('#import').click();await page.waitForURL('**/genie?q=checkout');await page.locator('.reply').first().waitFor()
  assert.deepEqual(errors,[])
  await page.close()
  console.log('PASS',engine.name(),width)
 }
 }finally{await browser.close()}
}
