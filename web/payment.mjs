const $=id=>document.getElementById(id)
const set=(id,text)=>{$(id).textContent=text}
const token=localStorage.getItem('token')||''
document.documentElement.dataset.theme=(localStorage.getItem('genie.theme')==='dark'||localStorage.getItem('night')==='1')?'dark':'light'
let preview=null,attempt=null,busy=false,enabled=false,checkoutOpen=false
try{preview=JSON.parse(sessionStorage.getItem('twiggy.test.checkout')||'null')}catch{}
sessionStorage.removeItem('twiggy.test.checkout')
async function api(path,body){
 const r=await fetch('/api/'+path,{method:body?'POST':'GET',cache:'no-store',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)})
 const x=await r.json()
 if(!r.ok)throw Error(typeof x.detail==='string'?x.detail:x.error||'Request failed. Please retry.')
 return x
}
const money=n=>'₹'+(n/100).toLocaleString('en-IN',{maximumFractionDigits:2})
function node(tag,text,cls){const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;return n}
function details(a){
 const div=document.createElement('div')
 div.append(node('div',money(a.amount),'payment-amount'))
 for(const x of a.items||[])div.append(node('p',x.quantity+' × '+x.name))
 if(a.address)div.append(node('p','Delivery address: '+a.address))
 return div
}
let sdk
function loadSdk(){
 if(window.Razorpay)return Promise.resolve()
 if(!sdk)sdk=new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src='https://checkout.razorpay.com/v1/checkout.js';script.async=true
  script.onload=()=>window.Razorpay?resolve():reject(Error('Checkout unavailable.'));script.onerror=()=>reject(Error('Could not load Razorpay. Check your connection.'))
  document.head.append(script)
 }).catch(e=>{sdk=null;throw e})
 return sdk
}
function button(label,handler){
 const b=node('button',label);b.type='button';b.onclick=()=>run(handler);return b
}
function show(a){
 attempt=a
 $('current').replaceChildren(details(a))
 set('status',a.status==='test_captured'?'Payment verified in Test Mode · Order '+a.order_id:'Test payment pending. No real money is charged.')
 $('start').hidden=a.status==='test_captured'||!enabled
 $('start').textContent='Open Razorpay test checkout'
}
async function update(){
 const x=await api('payments');enabled=x.enabled
 const history=$('history');history.replaceChildren()
 if(!x.attempts.length)history.append(node('p','No test payments yet.'))
 for(const a of x.attempts.slice().reverse()){
  const row=node('div','','payment-attempt'),info=node('div',''),actions=node('div','')
  info.append(node('b',money(a.amount)),node('p',(a.items||[]).map(d=>d.quantity+' × '+d.name).join(', ')),node('p',a.status==='test_captured'?'Test captured · '+a.order_id:'Pending / not yet verified','payment-status'))
  if(a.status!=='test_captured'&&enabled){
   actions.append(button('Check status',async()=>{show(await api('payments/reconcile',{attempt_id:a.attempt_id}));await update()}),button('Resume checkout',async()=>{show(await api('payments/reconcile',{attempt_id:a.attempt_id}));if(attempt.status==='pending')await openCheckout(attempt)}))
  }
  row.append(info,actions);history.append(row)
 }
}
async function run(fn){if(busy||checkoutOpen)return;busy=true;$('start').disabled=true;set('message','');try{await fn()}catch(e){set('message',e.message)}finally{busy=false;$('start').disabled=checkoutOpen}}
async function openCheckout(a){
 if(a.status==='test_captured')return
 await loadSdk()
 // Only public key ID and gateway order reference go to the provider-hosted checkout.
 const checkout=new Razorpay({key:a.key_id,amount:a.amount,currency:'INR',name:'Twiggy Genie',description:'Demo food order — TEST MODE',order_id:a.gateway_order_id,
  handler:result=>{checkoutOpen=false;return run(async()=>{show(await api('payments/verify',{attempt_id:a.attempt_id,razorpay_order_id:result.razorpay_order_id,razorpay_payment_id:result.razorpay_payment_id,razorpay_signature:result.razorpay_signature}));await update();if(attempt.status!=='test_captured')set('message','Payment is not captured yet. Check status before retrying.')})},
  modal:{ondismiss:()=>{checkoutOpen=false;$('start').disabled=false;set('message','Checkout closed. Check status or resume the same test order.');update().catch(()=>{})}}
 })
 checkout.on('payment.failed',()=>set('message','Test payment failed. Check status or retry the existing checkout.'))
 checkoutOpen=true
 try{checkout.open()}catch(e){checkoutOpen=false;throw e}
}
$('start').onclick=()=>run(async()=>{
 if(!attempt){
  if(!preview)throw Error('Review your bag in Genie first.')
  show(await api('payments/start',preview));preview=null;await update()
 }else{show(await api('payments/reconcile',{attempt_id:attempt.attempt_id}));await update()}
 await openCheckout(attempt)
})
run(async()=>{
 if(!token){set('status','Sign in to use test checkout.');$('current').append(node('p','Open your profile to sign in.'));const a=node('a','Sign in');a.href='/?signin=1';$('current').append(a);return}
 await update()
 if(!enabled){set('status','Razorpay Test Mode is not configured. Demo checkout remains available in Genie.');return}
 if(preview){const me=await api('me');$('current').replaceChildren(details({amount:me.cart.total*100,items:me.cart.items,address:me.profile.address}));set('status','Confirm the reviewed bag to open the test payment gateway.');$('start').hidden=false}
 else set('status','Review your bag in Genie to start a payment, or resume an existing test payment below.')
})
