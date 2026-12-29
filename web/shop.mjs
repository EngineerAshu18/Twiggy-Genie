import * as service from './service.mjs'
import {categories,findDishes,labels,baseName,photos,parse} from './search.mjs'

const $=s=>document.querySelector(s)
const dialog=$('dialog'), term=$('#term'), content=$('#content')
$('.genie-launch')?.addEventListener?.('click',e=>{if(term.value.trim()){e.preventDefault();sessionStorage.setItem('twiggy.genie.prompt',term.value.trim());location.href='/genie'}})
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const icons={
  bag:'M4 7h16l1 14H3zM8 10V6a4 4 0 1 1 8 0v4',
  heart:'M12 21 3.7 12.7C-2 6.5 6 0 12 6 18 0 26 6.5 20.3 12.7Z',
  pin:'M20 10Q20 15 12 22Q4 15 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  receipt:'M5 3l3 2 4-2 4 2 3-2v18l-3-2-4 2-4-2-3 2zM9 9h6M9 14h4',
  user:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0',
  search:'M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0M16 16l6 6',
  down:'M6 9l6 6 6-6',x:'M6 6l12 12M6 18 18 6',
  sort:'M7 20V4L3 8M17 4v16l4-4',home:'M3 10l9-8 9 8v11h-6v-8H9v8H3z',
  mic:'M9 5a3 3 0 1 1 6 0v7a3 3 0 1 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v4',
  clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
  leaf:'M4 19Q0 5 20 3Q22 22 6 19M2 22l12-12',
  star:'M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z',
  pepper:'M14 6q-1 8-12 13 15 3 18-10zM16 6q0-5 5-4',
  settings:'M3 7h4m5 0h9M3 17h9m5 0h4M7 7a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0M12 17a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0',
  check:'M4 12l5 5 11-11'
}
const svg=k=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[k]+'"/></svg>'
const icon=k=>'<i aria-hidden="true">'+svg(k)+'</i>'
document.querySelectorAll('[data-icon]').forEach(n=>n.innerHTML=svg(n.dataset.icon))
document.querySelectorAll('.bar [data-go=saved],.bar [data-go=orders],.bar [data-go=cart]').forEach(n=>n.setAttribute('aria-label',n.innerText||n.dataset.go))
const cities=['Bengaluru','Chennai','Delhi','Hyderabad','Mumbai','Pune']
const diets={veg:'Vegetarian',nonveg:'All dishes',eggetarian:'Vegetarian + egg',jain:'Jain'}
const allergens=['peanut','tree_nut','dairy','gluten','shellfish','soy','egg']
const sorts=[['veg','leaf','Veg only'],['fast','clock','30 min or less'],['cheap','','₹250 or less'],['top','star','Rated 4.5+'],['spicy','pepper','Spicy']]
const stages=['PLACED','ACCEPTED','PREPARING','OUT_FOR_DELIVERY','DELIVERED']
const starting=()=>({term:'',sort:0,category:null,page:12,saved:false,kitchen:''})
let state=starting(), menu=[], p, cart={items:[],total:0}, orders=[], active='', busy=false, ready=false
let focusDish,watch, nextAction, pending, timer, inputs, revision=0, suggestion=null, saved
const button=(a,s,v='',c='outline')=>'<button type="button" class="'+c+'" data-go="'+a+'" data-value="'+esc(v)+'">'+s+'</button>'
const block=(a,s,v='')=>button(a,s,v,'solid block')
const input=(label,name,val='',type='text',extra='')=>'<label>'+label+'<input name="'+name+'" type="'+type+'" value="'+esc(val)+'" '+extra+'></label>'
const lines=items=>Object.fromEntries(items.map(x=>[x.id,x.quantity]))
const money=n=>'₹'+n.toLocaleString('en-IN')
const dish=id=>menu.find(x=>x.id===id)
const msg=(title,body,action='reset',label='Clear filters')=>'<section class="empty"><h3>'+title+'</h3><p>'+body+'</p>'+button(action,label)+'</section>'
const picture=(d,cls='',child='')=>{
  const i=typeof d==='number'?d:photos.indexOf(baseName(d))
  if(i<0)return ''
  return '<span class="photo '+cls+'" style="--food:url(/web/assets/'+Math.floor(i/16)+'.webp);--pos:'+(i%4)*100/3+'% '+(Math.floor(i/4)%4)*100/3+'%">'+child+'</span>'
}
function toast(message){
  clearTimeout(timer)
  $('#toast').textContent=message
  timer=setTimeout(()=>$('#toast').textContent='',3200)
}
function fail(e){
  const msg=e.name==='TimeoutError'?'This is taking longer than expected. Check your orders before retrying.':e.message
  if(dialog.open)$('#error').textContent=msg
  else toast(msg)
}
function close(){
  watch?.abort()
  pending=null
  active=''
  dialog.close()
}
function panel(key,title,html){
  watch?.abort()
  if(key!=='review')pending=null
  active=key
  $('#modalTitle').textContent=title
  content.innerHTML=html
  $('#error').textContent=''
  if(!dialog.open)dialog.showModal()
  dialog.scrollTop=0
}
dialog.oncancel=e=>{e.preventDefault();close()}
dialog.onclick=e=>{if(e.target===dialog&&e.clientX<dialog.getBoundingClientRect().left)close()}
function confirmChange(title,message,label,fn){
  nextAction=fn
  panel('confirm',title,'<p>'+esc(message)+'</p>'+block('continue',label)+button('close','Keep as is'))
}
function controls(d){
  const count=cart.items.find(i=>i.id===d.id)?.quantity
  return count?'<div class="stepper"><button aria-label="Remove one '+esc(d.name)+'" data-go="minus" data-value="'+d.id+'">−</button>'+count+
    '<button aria-label="Add one '+esc(d.name)+'" data-go="add" data-value="'+d.id+'">+</button></div>':
    '<button class="add" aria-label="Add '+esc(d.name)+'" data-go="add" data-value="'+d.id+'">Add to cart</button>'
}
const love=x=>'<button class="love round" data-go="like" aria-label="Save '+esc(x.name)+'" aria-pressed="'+saved.has(x.id)+'" data-value="'+x.id+'">'+icon('heart')+'</button>'
const title=x=>'<span role="img" aria-label="'+x.veg_type+'" class="diet '+x.veg_type+'"></span>'+esc(baseName(x))
function card(x){
  return '<article><button class="image" data-go="dish" aria-label="View '+esc(x.name)+'" data-value="'+x.id+'">'+
    picture(x,'','<span class="minutes">'+icon('clock')+x.eta_minutes+' min</span>')+'</button>'+love(x)+
    '<div class="details">'+button('dish',title(x),x.id,'name')+'<div class="row sub">'+button('kitchen',esc(x.restaurant),x.restaurant_id,'vendor')+
    '<span class="rating">★ '+x.rating.toFixed(1)+'</span></div><div class="row"><strong class="money">'+money(x.price)+'</strong>'+controls(x)+'</div></div></article>'
}
const shopVisit=(()=>{
 const seed=1+Math.floor(Math.random()*100000)
 for(const key of ['localStorage','sessionStorage']){
  try{
   const store=window[key],last=Number(store.getItem('twiggy.store.visit'))
   const next=last>0&&Number.isSafeInteger(last)?last+1:seed
   store.setItem('twiggy.store.visit',String(next))
   return next
  }catch{}
 }
 return seed
})()
let tasteScope='demo',opened={},shopPrefs={}
function learnDish(item){
 if(!item)return
 opened[item.id]=Math.min(10,(Number(opened[item.id])||0)+1)
 try{localStorage.setItem('twiggy.open.'+tasteScope,JSON.stringify(opened))}catch{}
}
function ranking(items,history,views,faves){
 const bought=new Map(),families=new Map(),exact=new Map()
 for(const order of history.filter(o=>o.status!=='CANCELLED').slice(0,20)){
  for(const line of order.items)bought.set(line.id,(bought.get(line.id)||0)+1)
 }
 for(const x of items){
  const score=20*(bought.get(x.id)||0)+(faves.has(x.id)?10:0)+2*Math.min(10,Number(views[x.id])||0)
  if(!score)continue
  exact.set(x.id,score)
  families.set(x.cuisine,(families.get(x.cuisine)||0)+score)
 }
 const value=x=>(exact.get(x.id)||0)+Math.min(4,(families.get(x.cuisine)||0)*0.18)+x.rating-x.eta_minutes/120
 return {ranked:[...items].sort((a,b)=>value(b)-value(a)),bought,exact}
}
function freshMenu(items,visit){
 const seen=new Set(),first=[],rest=[]
 for(const item of items){
  const name=baseName(item)
  if(seen.has(name))rest.push(item)
  else{first.push(item);seen.add(name)}
 }
 const start=visit%(first.length||1)
 return first.slice(start).concat(first.slice(0,start),rest)
}
function render(){
  const options=state.saved?menu.filter(x=>saved.has(x.id)):menu
  const matches=findDishes(options,state,suggestion)
  const vendor=menu.find(d=>d.restaurant_id===state.kitchen)?.restaurant
  const heading=vendor|| (state.saved?'Saved dishes':state.term?'Results for “'+state.term+'”':state.category!==null?categories[state.category][0]+' in '+p.city:'Top picks in '+p.city)
  $('#saveCount').textContent=saved.size
  $('#town').textContent=p.city
  $('#heading').textContent=heading
  $('#sortLabel').textContent=labels[state.sort]&&state.sort?labels[state.sort]:'Sort by'
  $('#number').textContent=cart.items.reduce((n,x)=>n+x.quantity,0)
  $('#categories').innerHTML=categories.map(([name,i,re],index)=>!menu.some(d=>re.test(baseName(d).toLowerCase()))?'':'<button data-go="category" data-value="'+index+'" class="category" aria-pressed="'+(index===state.category)+'">'+picture(i)+esc(name)+'</button>').join('')
  $('#categories').hidden=!menu.length
  const filtered=sorts.some(([k])=>state[k])||state.term||vendor||state.saved||state.sort||state.category!==null
  if(filtered)$("#repeat").hidden=true
  if(filtered&&$(".art"))$(".art").hidden=true
  if(!filtered){
    const {ranked,bought,exact}=ranking(matches,orders,shopPrefs,saved)
    const repeat=ranked.filter(x=>bought.has(x.id)).slice(0,5)
    const shelf=$('#repeat')
    shelf.hidden=!repeat.length
    shelf.innerHTML=repeat.length?'<b>Order again</b>'+repeat.map(x=>button('dish',picture(x)+esc(x.name)+' · '+money(x.price),x.id,'repeatItem')).join(''):''
    const arranged=freshMenu(ranked,0)
    const count=Math.min(arranged.length,Math.max(2,Math.min(5,exact.size||4)))
    const top=arranged.slice(0,count)
    const idx=shopVisit%count
    const ordered=top.slice(idx).concat(top.slice(0,idx),arranged.slice(count))
    if(exact.size)$('#heading').textContent='Picked for you in '+p.city
    matches.splice(0,matches.length,...ordered)
    const featured=ordered[0]
    const art=$('.art')
    if(art){
      art.innerHTML=featured?'<button class="special" data-go="dish" data-value="'+esc(featured.id)+'">'+picture(featured)+'<span>'+esc(baseName(featured))+' ↗</span></button>':''
      art.hidden=!featured
      art.removeAttribute?.('aria-hidden')
    }
  }
  $('#filters').innerHTML=sorts.map(([k,i,label])=>'<button data-go="filter" data-value="'+k+'" aria-pressed="'+(!!state[k]||(k==='veg'&&['veg','jain'].includes(p.diet)))+'" class="chip">'+(i?icon(i):'')+label+'</button>').join('')+
    button('prefs',icon('settings')+'Preferences','','chip')+(filtered?button('reset','Clear all','','clear'):'')
  const query=parse(state.term)
  const info=[filtered?matches.length+' dishes':'',diets[p.diet],money(Math.min(p.budget,query.cap))+' budget']
  if(p.allergens.length||query.avoid.length)info.push('Excluding '+[...new Set([...p.allergens,...query.avoid])].join(', ').replaceAll('_',' '))
  if(suggestion)info.push('Related matches for '+(suggestion.query||suggestion.cuisine))
  $('#context').textContent=info.filter(Boolean).join(' · ')
  $('#grid').innerHTML=matches.slice(0,state.page).map(card).join('')||(state.saved&&!options.length?
    msg('Nothing saved here yet','Tap the heart on a dish to save it. Only dishes matching your current city and profile appear here.','reset','Browse dishes'):
    msg('No dishes match these choices','Try a different dish or clear filters. Your food preferences and budget will stay in place.','reset','Browse all dishes'))
  $('#more').innerHTML=matches.length>state.page?button('more','Show more dishes'):''
  document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('on',state.saved?b.dataset.go==='saved':b.dataset.go==='home'))
}
function jump(){ $('#results').scrollIntoView({block:'start'}) }
function reset(extra={}){
  revision++
  clearTimeout(inputs)
  suggestion=null
  state={...starting(),...extra}
  term.value=state.term
  render()
}
async function search(submit){
  const raw=term.value
  const query=raw.trim()
  const caret=term.selectionStart
  reset({term:query})
  if(!submit&&raw!==query){
    term.value=raw
    term.setSelectionRange(caret,caret)
  }
  if(!submit)return
  jump()
  const id=revision, parsed=parse(query)
  if(!query||service.demo||$('#grid article')||parsed.avoid.length||/allerg|without|avoid|\bno\b|free|नहीं/i.test(query))return
  try{
    const hint=await service.suggest(query)
    if(id===revision&&(hint.query||hint.cuisine)&&findDishes(menu,state,hint).length){suggestion=hint;render()}
  }catch{/* Keep explicit empty results when semantic search is offline. */}
}
term.oninput=()=>{
  if(!ready)return
  clearTimeout(inputs)
  revision++
  inputs=setTimeout(()=>search(false),180)
}
$('#search').onsubmit=e=>{e.preventDefault();if(ready){clearTimeout(inputs);term.blur();search(true)}}
function details(x){
  focusDish=x.id
  panel('dish',x.name,picture(x,'wide')+'<div class="row">'+button('kitchen',esc(x.restaurant),x.restaurant_id,'vendor')+'<b>★ '+x.rating.toFixed(1)+'</b></div>'+
    '<p>'+title(x)+' · '+x.eta_minutes+' min · '+money(x.price)+'</p><div class="panel"><b>'+({veg:'Vegetarian',egg:'Contains egg',nonveg:'Non-vegetarian'}[x.veg_type])+(x.jain_friendly?' · Jain-friendly':'')+'</b>Spice level '+x.spice_level+' of 5<br>Listed allergens · '+esc(x.allergens.join(', ').replaceAll('_',' ')||'None listed')+'</div>'+
    '<p class="muted">Photos are illustrative. Ingredient lists may be incomplete. Confirm allergies with the restaurant.</p><div class="row">'+button('like',icon('heart')+(saved.has(x.id)?'Saved':'Save'),x.id)+controls(x)+'</div>'+(cart.total?block('cart','View cart · '+money(cart.total)):''))
}
function orderLines(c,edit){
  return c.items.map(x=>'<div class="row line">'+picture(x)+'<div class="fill"><strong>'+esc(x.name)+'</strong><div class="muted">'+esc(x.restaurant)+' · '+x.quantity+' × '+money(x.price)+'</div></div>'+(edit?controls(x):'<b>'+money(x.price*x.quantity)+'</b>')+'</div>').join('')
}
function summary(c,edit=false){
  return '<h3>'+esc([...new Set(c.items.map(x=>x.restaurant))].join(' + '))+'</h3>'+orderLines(c,edit)+
    '<div class="row"><strong>Order total</strong><b>'+money(c.total)+'</b></div><div class="muted">'+c.eta_minutes+' min estimate · No extra charges</div>'
}
const steps=stage=>'<div class="steps">'+['Cart','Payment','Confirm'].map((x,i)=>'<span class="'+(i<=stage?'done':'')+'" '+(i===stage?'aria-current="step"':'')+'>'+ (i+1)+' '+x+'</span>').join('')+'</div>'
let payMode='Cash on delivery'
function payment(){
  if(!cart.total)return showCart()
  panel('payment','Payment · Demo',steps(1)+summary(cart)+'<div class="panel"><b>Deliver to</b><p>'+esc(p.address)+' · '+esc(p.city)+'</p>'+button('prefs','Edit address')+'</div><p>Choose a simulated payment method. No money will be collected.</p>'+button('method','Cash on delivery · Demo','Cash on delivery','outline block')+button('method','UPI · Demo','UPI','outline block')+button('method','Card · Demo','Card','outline block')+(service.demo?'':'<p><a href="/genie?q=checkout">Check Razorpay Test availability in Genie →</a></p>')+button('cart','Back to cart'))
}
function showCart(){
  panel('cart','Your cart',!cart.total?msg('Your cart is empty','Pick a dish to start your order.','home','Find food'):
    steps(0)+summary(cart,true)+'<div class="panel"><div class="row"><strong>'+esc(p.city)+'</strong>'+button('prefs','Edit','','')+'</div>'+esc(p.address)+
    '<progress max="'+p.budget+'" value="'+cart.total+'"></progress><span class="muted">'+money(p.budget-cart.total)+' remaining in your budget</span></div>'+
    block('payment','Continue to payment · '+money(cart.total))+button('kitchen','Add more from this kitchen',cart.items[0].restaurant_id)+button('clear','Empty cart','',''))
}
async function setBag(items,openBag=false){
  const last=active
  cart=await service.bag(items,lines(cart.items))
  render()
  if(openBag||last==='cart')showCart()
  else if(last==='dish'&&dialog.open)details(dish(focusDish))
  else {close();toast(cart.total?'Cart updated · '+money(cart.total):'Cart emptied')}
}
function change(id,delta){
  const x=dish(id),items=lines(cart.items)
  if(!x)return toast('Dish unavailable. Refresh your menu.')
  if(service.demo&&cart.total&&cart.items[0].restaurant_id!==x.restaurant_id){
    return confirmChange('Switch restaurants?','Replace the current cart from '+cart.items[0].restaurant+' with '+x.name+' from '+x.restaurant+'?','Replace cart',()=>setBag({[id]:1},true))
  }
  items[id]=(items[id]||0)+delta
  if(items[id]<=0)delete items[id]
  if(delta>0&&x.price+cart.total>parse(state.term).cap)return fail(Error('This would exceed your search budget. Change your search to adjust the limit.'))
  return setBag(items)
}
function review(c,again=false){
  pending=c
  panel('review',again?'Confirm high-value order':'Review your order',
    steps(2)+'<b>'+esc(payMode)+' · Demo</b>'+summary(c)+'<p>'+esc(p.address)+', '+esc(p.city)+'</p><div class="notice">'+
    (c.requires_second_confirmation?'This order exceeds ₹2,000. '+(again?'Confirm once more to proceed. ':'You’ll be asked to confirm twice. '):'')+
    'Simulation only. No payment or physical delivery.</div>'+
    block(again?'final':'approve',(again?'Confirm again · ':'Place demo order · ')+money(c.total))+button('cart','Back to cart'))
}
async function place(again){
  if(!pending||pending.expires_at<Date.now()/1000){showCart();throw Error('Review expired. Please review again.')}
  if(!again&&pending.requires_second_confirmation)return review(pending,true)
  const approval=pending
  pending=null
  let order
  try{
    order=service.demo?await service.call('place_order',{confirmation_id:approval.confirmation_id,second_confirmation:again}):await service.demoCheckout({confirmation_id:approval.confirmation_id,second_confirmation:again,method:({'UPI':'demo_upi','Card':'demo_card','Cash on delivery':'demo_cod'})[payMode]})
  }catch(e){
    panel('uncertain','Check order status','<p>We could not confirm the result. Check your orders before placing again.</p>'+block('orders','Check orders'))
    throw e
  }
  try{localStorage.setItem('twiggy.method.'+tasteScope+'.'+order.order_id,payMode)}catch{}
  orders.unshift(order)
  cart={items:[],total:0}
  render()
  tracking(order)
}
function showOrders(){
  panel('orders','Your orders',orders.length?orders.map(o=>'<section class="panel"><div class="row"><b>'+esc([...new Set(o.items.map(x=>x.restaurant))].join(' + '))+'</b><b>'+money(o.total)+'</b></div>'+
    esc(o.items.map(x=>x.quantity+' × '+x.name).join(', '))+'<div class="muted">'+esc(o.status.replaceAll('_',' '))+' · '+esc(localStorage.getItem('twiggy.method.'+tasteScope+'.'+o.order_id)||(o.payment_method==='razorpay_test'?'Razorpay Test · verified':'Demo'))+' · '+new Date(o.created*1000).toLocaleString('en-IN')+'</div><div class="row">'+button('track','Details',o.order_id)+button('repeat','Order again',o.order_id)+'</div></section>').join(''):msg('No orders yet','Your order history will appear here.','home','Explore food'))
}
function tracking(o){
  const draw=current=>{
    const at=stages.indexOf(current.status)
    const i=orders.findIndex(ord=>ord.order_id===current.order_id)
    if(i>=0)orders[i]=current
    content.innerHTML='<div class="notice">Simulated order #'+esc(current.order_id)+'</div>'+
      (at<0?'<h3>Order cancelled</h3>':'<ol class="timeline">'+stages.map((name,j)=>'<li class="'+(j<=at?'done':'')+'">'+name.replaceAll('_',' ')+'</li>').join('')+'</ol>')+
      summary(current)+'<p>'+esc(current.address)+'</p>'+(at===0||at===1?button('cancel','Cancel order',current.order_id):'')+button('orders','All orders')
  }
  panel('track','Order details','')
  draw(o)
  if(['DELIVERED','CANCELLED'].includes(o.status))return
  watch=new AbortController()
  Promise.resolve(service.track(o,watch.signal,draw)).catch(e=>{if(e.name!=='AbortError')fail(Error('Tracking interrupted. Open Orders to refresh.'))})
}
function city(){
  panel('city','Choose your city','<p class="muted">Menus are currently available in these six cities. Switching cities clears your cart and restores the saved address for that city.</p>'+cities.map(c=>button('switch',c+(p.city===c?icon('check'):''),c,'option '+(p.city===c?'selected':''))).join('')+button('prefs','Edit delivery preferences'))
}
function prefs(){
  panel('prefs','Profile & preferences','<form class="stack" id="prefs">'+input('Your name','display_name',p.display_name||'','text','maxlength="60" autocomplete="name"')+'<label>Diet<select name="diet">'+Object.entries(diets).map(([k,v])=>'<option value="'+k+'" '+(p.diet===k?'selected':'')+'>'+v+'</option>').join('')+'</select></label>'+
  input('Order budget in ₹','budget',p.budget,'number','required min="1" max="100000"')+input('Delivery label in '+p.city,'address',p.address,'text','required maxlength="160"')+
  (service.demo?'<p class="muted">Estimates use your city centre. This preview saves changes only in this browser.</p>':'<details><summary>Location for delivery estimates</summary><div class="row">'+input('Latitude','lat',p.lat??'','number','step="any" min="-90" max="90"')+input('Longitude','lng',p.lng??'','number','step="any" min="-180" max="180"')+'</div><p class="muted">Leave both empty to use the city centre.</p></details>')+
  '<fieldset><legend>Allergens to avoid</legend><div class="checks">'+allergens.map(a=>'<label><input name="avoid" type="checkbox" value="'+a+'" '+(p.allergens.includes(a)?'checked':'')+'>'+a.replace('_',' ')+'</label>').join('')+'</div></fieldset><p class="muted">Incompatible items will clear the cart. Restaurants may use shared equipment.</p><button class="solid block">Save preferences</button></form>')
}
let demoAccess=false,afterLogin='account'
try{demoAccess=sessionStorage.getItem('twiggy.demo.access')==='yes'}catch{}
const member=()=>service.demo?demoAccess:service.signedIn()
const avatarKey=()=> 'twiggy.avatar.'+tasteScope
function avatar(){
 if(!member())return ''
 const data=localStorage.getItem(avatarKey())||''
 return /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(data)?data:''
}
function portrait(){
 const src=avatar()
 return src?'<img src="'+src+'" alt="Profile photo">':esc((p.display_name||'T').trim().slice(0,1).toUpperCase()||'T')
}
function refreshPortrait(){
 const node=$('.user-icon')
 node.innerHTML=member()?portrait():icon('user')
 node.title=member()?'My profile':'Sign in'
}
function appearance(dark){
 document.documentElement?.classList.toggle('night',dark)
 $('#appearance').textContent=dark?'☀ Light':'☾ Dark'
 $('#appearance').setAttribute?.('aria-pressed',String(dark))
}
const useDark=()=>{const mode=localStorage.getItem('genie.theme');return mode==='dark'||(mode==='system'&&matchMedia('(prefers-color-scheme: dark)').matches)||(!mode&&localStorage.getItem('night')==='1')}
appearance(useDark())
$('#appearance').onclick=()=>{
 const dark=!document.documentElement.classList.contains('night')
 localStorage.setItem('night',dark?'1':'0');localStorage.setItem('genie.theme',dark?'dark':'light')
 appearance(dark)
}
function login(target){
 afterLogin=target
 const intro='<div class="welcome"><b>twiggy.</b><h3>Welcome back</h3><p>Your favourites, addresses and orders in one place.</p></div>'
 const demoForm='<form class="stack" id="demoLogin"><p class="notice">Demo account · Use the sample details below. This is a local preview, not a secure sign-in.</p>'+
 input('Demo email','email','demo@twiggy.example','email','required autocomplete="off"')+
 input('Demo PIN · 1234','pin','1234','password','required inputmode="numeric" maxlength="4" autocomplete="off"')+
 '<button class="solid block" type="submit">Sign in to demo →</button></form>'
 const liveForm='<form class="stack" id="auth"><p>The site owner can see your sign-up email, registration date, successful login count and last login time for account management. Guest orders stay separate.</p>'+input('Email','email','','email','required autocomplete="email"')+input('Password','password','','password','required minlength="8" maxlength="256"')+'<button class="solid block" value="login">Sign in</button><button class="outline" value="signup">Create account</button></form>'
 panel('login',service.demo?'Demo sign in':'Sign in',intro+(service.demo?demoForm:liveForm+'<p><a href="/?signin=1">Continue with Google →</a></p><p><a href="/?forgot=1">Forgot password?</a></p>'))
}
function enterDemo(email,pin){
 if(!service.demo||email!=='demo@twiggy.example'||pin!=='1234')throw Error('Use demo@twiggy.example and PIN 1234.')
 demoAccess=true
 try{sessionStorage.setItem('twiggy.demo.access','yes')}catch{}
 refreshPortrait()
 return act(afterLogin)
}
function account(){
 if(!member())return login('account')
 const locations=Object.entries({...p.addresses,[p.city]:p.address}).filter(([c])=>cities.includes(c))
 const identity='<div class="identity"><div class="portrait">'+portrait()+'</div><b>'+esc(p.display_name|| (service.demo?'Demo user':'My account'))+'</b><p>'+saved.size+' saved · '+orders.length+' orders</p>'+
 '<label class="pickPhoto">'+(avatar()?'Change photo':'＋ Add photo')+'<input type="file" id="avatarFile" accept="image/jpeg,image/png,image/webp"></label>'+
 (avatar()?button('removePhoto','Remove photo','','clear'):'')+'<small>Photo stays on this device · JPG, PNG or WebP up to 5 MB</small></div>'
 panel('account','My profile',identity+(service.demo?'':'<a class="outline block" href="/profile">View personal details →</a>')+
 '<div class="profileLinks">'+button('prefs','Edit profile & diet')+button('orders','My orders')+button('saved','Saved dishes')+button('cart','My cart')+'</div>'+
 '<div class="row"><h3>Saved locations</h3>'+button('city','Change city','','clear')+'</div>'+
 locations.map(([c,address])=>button(c===p.city?'prefs':'switch','<span><b>'+esc(c)+'</b><br>'+esc(address)+'</span>'+(c===p.city?'Edit →':'Use →'),c,'option addressRow '+(c===p.city?'selected':''))).join('')+
 button('locateShop',icon('pin')+' Find nearby delivery city')+
 (service.demo?'<small>Demo only. Use sample addresses.</small>'+button('wipe','Reset demo','','clear'):'')+button('logout','Sign out','','outline block'))
}
content.onchange=e=>{
 if(e.target.id!=='avatarFile')return
 const f=e.target.files[0]
 if(!f)return
 run(async()=>{
  if(!['image/jpeg','image/png','image/webp'].includes(f.type)||f.size>5*1024*1024)throw Error('Choose a JPG, PNG or WebP up to 5 MB.')
  const url=URL.createObjectURL(f)
  try{
   const img=new Image()
   img.src=url
   await img.decode()
   const square=Math.min(img.naturalHeight,img.naturalWidth)
   const canvas=document.createElement('canvas')
   canvas.width=canvas.height=256
   const ctx=canvas.getContext('2d')
   ctx.fillStyle='#eef6ef';ctx.fillRect(0,0,256,256)
   ctx.drawImage(img,(img.naturalWidth-square)/2,(img.naturalHeight-square)/2,square,square,0,0,256,256)
   localStorage.setItem(avatarKey(),canvas.toDataURL('image/jpeg',.87))
   refreshPortrait()
   if(active==='account'&&dialog.open)account()
  }catch{throw Error('Could not save this photo. Try another image or check browser storage.')}
  finally{URL.revokeObjectURL(url)}
 })
}
async function nearbyCity(){
 if(!navigator.geolocation)return city()
 const pos=await new Promise((ok,no)=>navigator.geolocation.getCurrentPosition(ok,()=>no(Error('Location unavailable. Choose Change city to select manually.')),{timeout:8000}))
 const {latitude:y,longitude:x}=pos.coords
 const centres=[[12.97,77.59],[13.08,80.27],[28.61,77.21],[17.39,78.49],[19.08,72.88],[18.52,73.86]]
 const distances=centres.map(([a,b])=>111*Math.hypot(y-a,(x-b)*Math.cos(a*Math.PI/180)))
 const near=cities[distances.indexOf(Math.min(...distances))]
 if(!dialog.open)return
 if(Math.min(...distances)>35)throw Error('No demo city within 35 km. Choose Change city to browse manually.')
 if(near===p.city)return prefs()
 return confirmChange('Use '+near+'?','Only the city is saved. Changing city clears your cart.','Use city',()=>saveProfile({...p,city:near,address:p.addresses?.[near]||'City centre',lat:null,lng:null}))
}
function mic(){
  const Speech=window.SpeechRecognition||window.webkitSpeechRecognition
  if(!Speech)return toast('Voice search is unavailable in this browser. Type in the search bar.')
  const rec=new Speech()
  rec.lang='en-IN'
  rec.onresult=e=>{term.value=e.results[0][0].transcript;search(true)}
  rec.onerror=()=>toast('Microphone unavailable. Try typing instead.')
  rec.start()
  toast('Listening…')
}
async function saveProfile(data){
  const addresses={...p.addresses}
  if(p.address.trim())addresses[p.city]=p.address
  if(data.address.trim())addresses[data.city]=data.address
  else throw Error('Enter a delivery address label.')
  const reopen=active==='prefs'
  await service.profile({...data,addresses})
  close()
  await boot()
  if(reopen&&ready)account()
}
async function act(a,v){
  if(a==='close')return close()
  if(a==='retry')return boot()
  if(!ready)return
  if(['account','orders','prefs','wipe','removePhoto','locateShop'].includes(a)&&!member())return login(a)
  switch(a){
    case 'removePhoto':localStorage.removeItem(avatarKey());refreshPortrait();return account()
    case 'locateShop':return nearbyCity()
    case 'home':close();reset();window.scrollTo(0,0);break
    case 'reset':close();reset();jump();break
    case 'saved':close();reset({saved:true});jump();break
    case 'like':
      if(saved.has(v))saved.delete(v);else saved.add(v)
      localStorage.setItem('twiggy.liked.'+tasteScope,JSON.stringify([...saved]))
      toast(saved.has(v)?'Saved to your favourites':'Removed from saved')
      render()
      if(active==='dish')details(dish(v))
      break
    case 'category':reset({category:state.category===+v?null:+v});jump();break
    case 'kitchen':close();reset({kitchen:v});jump();break
    case 'sort':panel('sort','Sort dishes',labels.map((l,i)=>button('choose',l+(state.sort===i?icon('check'):''),i,'option '+(state.sort===i?'selected':''))).join(''));break
    case 'choose':state.sort=+v;state.page=12;close();render();break
    case 'filter':if(v==='veg'&&['veg','jain'].includes(p.diet))return prefs();revision++;state[v]=!state[v];state.page=12;render();break
    case 'more':state.page+=12;render();break
    case 'dish':learnDish(dish(v));details(dish(v));break
    case 'cart':({cart}=await service.me());render();showCart();break
    case 'add':case 'minus':return change(v,a==='add'?1:-1)
    case 'clear':return confirmChange('Empty cart?','All dishes will be removed.','Empty cart',()=>setBag({}))
    case 'continue':return nextAction()
    case 'payment':return payment()
    case 'method':{
      payMode=v
      const preview=await service.call('preview_order')
      if(preview.total!==cart.total||JSON.stringify(lines(preview.items))!==JSON.stringify(lines(cart.items))){
        cart=preview;showCart();throw Error('Your cart changed. Check it again.')
      }
      return review(preview)
    }
    case 'approve':case 'final':return place(a==='final')
    case 'orders':({orders}=await service.me());showOrders();break
    case 'track':tracking(await service.call('track_order',{order_id:v}));break
    case 'cancel':return confirmChange('Cancel this order?','You can cancel before preparation begins.','Cancel order',async()=>tracking(await service.call('cancel_order',{order_id:v})))
    case 'repeat':{
      const order=orders.find(o=>o.order_id===v)
      if(order.items.some(x=>!dish(x.id)))throw Error('Some dishes are unavailable in this city or profile.')
      const repeat=()=>setBag(lines(order.items),true)
      return cart.total?confirmChange('Replace your cart?','Replace the current dishes with this past order?','Replace cart',repeat):repeat()
    }
    case 'switch':{
      if(v===p.city)return close()
      const changeCity=()=>saveProfile({...p,city:v,lat:null,lng:null,address:p.addresses?.[v]||'City centre'})
      return cart.total?confirmChange('Switch to '+v+'?','Your current cart will be emptied.','Switch city',changeCity):changeCity()
    }
    case 'account':account();break
    case 'logout':
      if(service.demo){
        demoAccess=false
        try{sessionStorage.removeItem('twiggy.demo.access')}catch{}
        refreshPortrait();close();reset();return toast('Signed out of demo')
      }
      return service.account('logout',{})
    case 'wipe':if(service.demo)return confirmChange('Reset demo?','Clear saved dishes and orders on this device.','Reset',()=>{localStorage.removeItem(avatarKey());sessionStorage.removeItem('twiggy.demo.access');localStorage.removeItem('twiggy.local.v2');localStorage.removeItem('twiggy.liked.demo');localStorage.removeItem('twiggy.open.demo');location.reload()});break
    case 'prefs':prefs();break
    case 'city':city();break
    case 'mic':mic();break
  }
}
async function run(fn){
  if(busy)return
  busy=true
  try{await fn()}catch(e){
    if(e.status===409){({cart}=await service.me());render();showCart()}
    fail(e)
  }finally{busy=false}
}
document.addEventListener('click',e=>{
  const action=e.target.closest('[data-go]')
  if(action){e.preventDefault();run(()=>act(action.dataset.go,action.dataset.value))}
})
content.onsubmit=e=>{
  e.preventDefault()
  const fields=new FormData(e.target)
  if(e.target.id==='demoLogin')return run(()=>enterDemo(fields.get('email'),fields.get('pin')))
  if(e.target.id==='auth')return run(()=>service.account(e.submitter.value,Object.fromEntries(fields)))
  const updated={...p,...Object.fromEntries(fields),budget:+fields.get('budget'),allergens:fields.getAll('avoid'),lat:fields.get('lat')||null,lng:fields.get('lng')||null}
  delete updated.avoid
  if(!!updated.lat!==!!updated.lng)return fail(Error('Enter both coordinates or leave both blank.'))
  run(()=>saveProfile(updated))
}
async function boot(){
  ready=false
  try{
    ;({profile:p,orders,cart,list:menu,taste_id:tasteScope='demo'}=await service.load())
    saved=new Set()
    try{
      const ids=JSON.parse(localStorage.getItem('twiggy.liked.'+tasteScope)||'[]')
      if(Array.isArray(ids))saved=new Set(ids)
      opened=JSON.parse(localStorage.getItem('twiggy.open.'+tasteScope)||'{}')||{}
    }catch{opened={}}
    shopPrefs={...opened}
    refreshPortrait()
    ready=true
    reset()
    if(term.value)search(false)
    if(typeof location!=='undefined'&&location.hash.startsWith('#open-')){
      const [action,value]=location.hash.slice(6).split(':')
      history.replaceState(null,'',location.pathname+location.search)
      if(['account','orders','cart','saved','prefs'].includes(action))await act(action)
      if(action==='dish'&&dish(value))details(dish(value))
    }
    if(typeof location!=='undefined'&&typeof URLSearchParams!=='undefined'){const view=new URLSearchParams(location.search).get('view');const target={india:'explore',compare:'compareNow',tastes:'tasteNow'}[view];if(target)$('#'+target).click()}
    if(matchMedia('(max-width:680px)').matches)term.placeholder='Search food or restaurants'
  }catch(e){
    $('#grid').innerHTML=msg('Couldn’t load the menu',esc(e.message),'retry','Try again')
  }
}
boot()

if(typeof document.createElement==='function'){
 let atlas
 window.twiggyShop={
  setTheme:appearance,
  count:()=>cart.items.reduce((n,x)=>n+x.quantity,0),
  city:()=>p.city,
  offer:name=>menu.filter(x=>baseName(x).toLowerCase()===name.toLowerCase()&&x.name===baseName(x)).sort((a,b)=>a.price-b.price)[0],
  open:(action,id)=>{
   if(!['account','orders','prefs','cart','home','add'].includes(action))return
   atlas.hidden=true
   document.body.style.overflow=''
   if(action==='add')return run(async()=>{
     reset()
     await change(id,1)
     if(!dialog.open)showCart()
   })
   run(()=>act(action))
  }
 }
 for(const [id,target] of [['compareNow','budgetPanel'],['tasteNow','tasteTitle'],['languageNow','lang']]){
   $('#'+id).onclick=()=>{
    if(!ready)return toast('Please wait for the menu')
    const loaded=!!atlas?.contentWindow?.updateStore
    $('#explore').click()
    const reveal=()=>{
      const element=atlas.contentDocument.getElementById(target)
      if(!element)return
      atlas.contentWindow.theme?.(useDark())
      const parent=element.closest('details')
      if(parent)parent.open=true
      element.scrollIntoView({block:'start'})
      if(target==='lang')element.focus()
    }
    if(loaded)reveal()
    else atlas.addEventListener('load',reveal,{once:true})
   }
 }
 $('#explore').onclick=e=>{
   e.preventDefault()
   if(!ready)return toast('Please wait for the menu')
   if(!atlas){
    atlas=document.createElement('iframe')
    atlas.title='Explore India'
    atlas.className='atlasView'
    const embedded=document.getElementById('discoveryData')
    if(embedded)atlas.srcdoc=new TextDecoder().decode(Uint8Array.from(atob(embedded.textContent.trim()),c=>c.charCodeAt(0)))
    else atlas.src='/web/india.html?v=20261228-beginner'
    atlas.addEventListener('load',()=>{atlas.contentWindow.theme?.(useDark());atlas.contentWindow.updateStore?.()})
    document.body.append(atlas)
   }else{atlas.hidden=false;atlas.contentWindow.updateStore?.();atlas.contentWindow.theme?.(useDark())}
   document.body.style.overflow='hidden'
 }
}
