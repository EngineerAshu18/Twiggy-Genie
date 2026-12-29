import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
const {chromium,firefox,webkit}=createRequire(import.meta.url)('playwright')
const base='http://127.0.0.1:8011'
for(const engine of (process.env.CHROMIUM_PATH?[chromium]:[chromium,firefox,webkit])){
 const browser=await engine.launch(engine.name()==='chromium'&&process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{})
 try{
  for(const width of [375,1440]){
   const page=await browser.newPage({viewport:{width,height:900}})
   const errors=[];page.on('pageerror',e=>errors.push(e.message))
   let captured=false,verified=0
   const attempt={attempt_id:'a'.repeat(24),gateway_order_id:'order_Mock123',amount:18400,currency:'INR',key_id:'rzp_test_MockOnly',status:'pending',items:[{name:'Paneer',quantity:1}],address:'City centre',order_id:null}
   await page.addInitScript(()=>{
    localStorage.setItem('token','browser-test-token')
    sessionStorage.setItem('twiggy.test.checkout',JSON.stringify({confirmation_id:'mock-confirmation-123'}))
    window.Razorpay=class{
     constructor(options){this.options=options}
     on(){}
     open(){setTimeout(()=>this.options.handler({razorpay_order_id:this.options.order_id,razorpay_payment_id:'pay_Mock123',razorpay_signature:'a'.repeat(64)}),100)}
    }
   })
   await page.route('**/api/**',async route=>{
    const path=new URL(route.request().url()).pathname
    let value
    if(path==='/api/payments')value={enabled:true,attempts:captured?[{...attempt,status:'test_captured',order_id:'demo123'}]:[]}
    else if(path==='/api/me')value={profile:{address:'City centre'},cart:{total:184,items:attempt.items}}
    else if(path==='/api/payments/start')value=attempt
    else if(path==='/api/payments/verify'){verified++;captured=true;value={...attempt,status:'test_captured',order_id:'demo123'}}
    else return route.continue()
    await route.fulfill({json:value})
   })
   await page.goto(base+'/payment')
   await page.locator('#start').waitFor({state:'visible'})
   assert.match(await page.locator('#current').innerText(),/184/)
   await page.locator('#start').click()
   await page.locator('#status').filter({hasText:'Payment verified in Test Mode'}).waitFor()
   await page.locator('#history').filter({hasText:'Test captured'}).waitFor()
   assert.equal(await page.locator('#start').isVisible(),false)
   assert.equal(verified,1)
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
   assert.deepEqual(errors,[])
   await page.close()
   console.log('PASS payment UI',engine.name(),width)
  }
 }finally{await browser.close()}
}
