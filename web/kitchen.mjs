import {Genie} from './agent.mjs?v=20261229-hinglish'
import {detectDish,language,choose,isApproval,findCity} from './conversation.mjs?v=20261229-hinglish'
import {photos,baseName} from './search.mjs'
const $=s=>document.querySelector(s)
const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const paths={
 user:'M20 21a8 8 0 0 0-16 0M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
 spark:'M12 2Q12 12 2 12Q12 12 12 22Q12 12 22 12Q12 12 12 2M19 2v5m-2-3h5',
 compass:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M16 8l-3 6-5 2 3-6z',
 clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
 code:'M7 6l-6 6 6 6m10-12 6 6-6 6M14 3l-4 18',
 settings:'M3 7h5m4 0h9M3 17h9m4 0h5M8 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0M12 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
 pin:'M20 10Q20 15 12 22Q4 15 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 sound:'M3 9h4l6-5v16l-6-5H3zM17 8q4 4 0 8m3-11q6 7 0 14',
 mic:'M9 5a3 3 0 1 1 6 0v7a3 3 0 1 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v4',
 bag:'M4 7h16l1 15H3zM8 10V6a4 4 0 1 1 8 0v4'
}
document.querySelectorAll('[data-i]').forEach(i=>i.innerHTML='<svg viewBox="0 0 24 24"><path d="'+paths[i.dataset.i]+'"/></svg>')
let razorpayEnabled=false
let token=localStorage.token,agent,p,cart,orders,busy=false,voice=false,timer,history=[],trace=[],seen={},watching=new Set(),pendingCity=null,paymentBusy=false,cityNames=['Bengaluru','Bangalore','Mumbai','Delhi','Pune','Hyderabad','Chennai','Lucknow','Patna','Kolkata','Jaipur','Ahmedabad','Kochi','Varanasi','Gaya','Kanpur','Noida','Gurugram']
const dialog=$('dialog'),feed=$('#feed')
function toast(msg){
  if(dialog.open) return $('#err')?$('#err').textContent=msg:alert(msg)
  $('#toast').textContent=msg
  clearTimeout(timer)
  timer=setTimeout(()=>$('#toast').textContent='',3600)
}
function close(){
  dialog.close()
  document.querySelectorAll('.open,.show').forEach(n=>n.classList.remove('open','show'))
}
function modal(title,body){
  close()
  $('#modal').innerHTML='<h2>'+title+'</h2>'+body+'<p id="err" role="alert"></p>'
  dialog.showModal()
}
async function api(path,body,method=body?'POST':'GET'){
  const res=await fetch('/api/'+path,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)})
  const data=await res.json()
  if(!res.ok) throw Error(data.detail?.[0]?.msg||data.detail||data.error)
  return data
}
function photo(x,inside=''){
  const index=photos.indexOf(baseName(x))
  if(index<0)return '<div class="photo unknown">'+inside+'</div>'
  return '<div class="photo" style="background-image:url(/web/assets/'+Math.floor(index/16)+'.webp);background-size:400% 400%;background-position:'+(index%4)*100/3+'% '+(Math.floor(index/4)%4)*100/3+'%">'+inside+'</div>'

}
function cards(list,numbered=false){
  return list.map(x=>{
    seen[x.id]=x
    const index=numbered?(agent.choices||[]).findIndex(d=>d.id===x.id):-1
    return '<article data-act="dish" data-v="'+x.id+'">'+photo(x,'<span class="star">★ '+x.rating+'</span>')+
    '<div class="info"><div class="name">'+(index>=0?(index+1)+'. ':'')+escape(x.name)+'</div><div class="meta">'+escape(x.restaurant)+'<br>'+x.eta_minutes+' min · '+x.veg_type+' · '+x.spice_level+'/5 heat</div><div class="row"><b>₹'+x.price+'</b><button class="add" title="Add '+escape(x.name)+'" data-act="add" data-v="'+x.id+'">+</button></div></div></article>'
  }).join('')
}
const chip=(t,a='ask',v=t)=>'<button class="chip" data-act="'+a+'" data-v="'+escape(v)+'">'+escape(t)+'</button>'
const primary=(t,a,v='')=>'<button class="primary" data-act="'+a+'" data-v="'+v+'">'+t+'</button>'
async function welcome(){
  feed.innerHTML=$('#welcome').innerHTML
  const hour=Number(new Date().toLocaleString('en-GB',{timeZone:'Asia/Kolkata',hour:'2-digit',hourCycle:'h23'}))
  const meal=hour<11?'Breakfast':hour<16?'Lunch':hour<19?'Snacks':'Dinner'
  $('#chips').innerHTML=chip('🔥  Something spicy','ask','Show something spicy')+chip('₹  Under 300','ask','Show dishes under ₹300')+chip('◷  In 30 min','ask','Show meals in 30 minutes')+chip('✦  '+meal,'ask','Suggest '+(meal==='Snacks'?'chaat':meal==='Breakfast'?'dosa':meal))
  const examples=[['Budget + time','Show something spicy under ₹300 in 30 minutes'],['Hindi / Hinglish','Mujhe teekha paneer 300 ke andar'],['Discover something new','Surprise me'],['Combo order','2 masala dosa and a medu vada'],['Avoid an allergen','Show food without peanuts under ₹300'],['Dietary preference','Show a Jain lunch']]
  $('#examples').innerHTML=examples.map(([label,t])=>'<button class="example" data-act="ask" data-v="'+escape(t)+'"><b>'+escape(label)+'</b><span>'+escape(t)+'</span></button>').join('')
  const {dishes}=await agent.call('search_restaurants',{limit:500})
  let list=[]
  for(const re of [/paneer tikka|chilli paneer/i,/dosa/i,/biryani/i,/noodles/i,/gulab jamun/i,/chaat/i,/dal/i,/salad/i]){
    const d=dishes.find(x=>re.test(x.name)&&!list.includes(x))
    if(d) list.push(d)
  }
  list=[...new Set([...list,...dishes])]
  if($('#cards')) $('#cards').innerHTML=cards(list.slice(0,matchMedia('(max-width:780px)').matches?4:3))||'No dishes in budget. Edit preferences.'
}
const empty='<div class="empty"><svg viewBox="0 0 140 120"><circle cx="70" cy="60" r="56" fill="#f6f2ff"/><g stroke="#6844b8" stroke-width="2.5" stroke-linejoin="round" fill="#d9c7ff" transform="rotate(-9 70 65)"><path d="M40 39H97L104 96H34Z"/><path d="M54 51V34a14 14 0 0 1 28 0v17" fill="none"/><path d="M55 61v6m24-6v6m-18 6q6 8 12 0" stroke-linecap="round"/></g><text x="99" y="39" font-size="29" fill="#8453ea">✦</text><text x="12" y="83" font-size="21" fill="#8453ea">✦</text></svg><h2>Your bag is empty</h2><p>Pick a dish or tell Genie what you’re in the mood for.</p>'+chip('Explore menu ↗','browse')+'</div>'
async function refresh(){
  const me=await api('me')
  ;({profile:p,orders,cart}=me)
  $('#location').textContent=agent?.discoveryCity?agent.discoveryCity+' · Explore only':p.city
  $('#location').title=agent?.discoveryCity?'Discovery only. Saved delivery city: '+p.city:'Change delivery city and preferences'
  if(!history.length&&me.taste_id){try{history=JSON.parse(localStorage.getItem('twiggy.chat.'+me.taste_id)||'[]')}catch{};history=Array.isArray(history)?history:[]}
  window.chatScope=me.taste_id
  $('#identity').textContent=localStorage.member?(p.display_name||'My Profile'):'Guest · Sign in'
  $('#accountAvatar').textContent=localStorage.member?(p.display_name||'M').trim().slice(0,1).toUpperCase()||'M':'G'
  $('#count').textContent=$('#qty').textContent=cart.items.reduce((n,x)=>n+x.quantity,0)
  $('#items').innerHTML=cart.total?cart.items.map(x=>'<b>'+escape(x.restaurant)+'</b><div class="line">'+photo(x)+'<div class="space"><b>'+escape(x.name)+'</b><br>'+chip('−','set',x.id+':'+(x.quantity-1))+' '+x.quantity+' '+chip('+','set',x.id+':'+(x.quantity+1))+'</div>₹'+x.quantity*x.price+'</div>').join('')+'<div class="row"><h2>Total</h2><b>₹'+cart.total+'</b></div>'+cart.eta_minutes+' min · '+escape(p.address)+primary('Review order →','ask','Review'):empty
  const context=agent?.constraints
  const chatLimits=context?'<div class="panel"><b>Current chat limits</b><div class="meta">₹'+context.cap+(context.diet?' · '+escape(context.diet):'')+(context.noOnionGarlic?' · no onion/garlic preference':'')+(context.eta<999?' · '+context.eta+' min':'')+(context.allergy.length?' · avoid '+escape(context.allergy.join(', ')):'')+'</div><div class="meta">'+(agent.discoveryCity?'Exploring '+escape(agent.discoveryCity)+' · delivery remains '+escape(p.city):'Delivery: '+escape(p.city))+'</div></div>':''
  $('#safety').innerHTML=chatLimits+'<div class="panel"><div class="row"><b>Order budget</b> ₹'+cart.total+' / ₹'+p.budget+'</div><progress value="'+cart.total+'" max="'+p.budget+'"></progress><div class="meta">₹'+(p.budget-cart.total)+' remaining</div></div><div class="panel"><div class="row"><b>✓  Food preferences</b><button data-act="profile">Edit</button></div>'+({veg:'Vegetarian',jain:'Jain',nonveg:'Non-vegetarian',eggetarian:'Eggetarian'}[p.diet])+'<div class="meta">'+(p.allergens.length?'Avoid '+escape(p.allergens.join(', ')):'No allergies set')+'</div></div>'
}
function bubble(type,text){
  const node=document.createElement('div')
  node.className=type
  node.textContent=text
  feed.append(node)
  node.scrollIntoView({block:'nearest'})
  return node
}
async function watch(order){
  const key=order.order_id
  if(watching.has(key)) return
  watching.add(key)
  const node=bubble('panel','Tracking…')
  const res=await fetch('/api/events/'+key,{headers:{Authorization:'Bearer '+token}})
  let buf=''
  for await(const chunk of res.body.pipeThrough(new TextDecoderStream())){
    buf+=chunk
    while(buf.includes('\n\n')){
      const end=buf.indexOf('\n\n')
      const o=JSON.parse(buf.slice(6,end))
      buf=buf.slice(end+2)
      node.textContent='#'+key+'  ·  '+o.status.replaceAll('_',' ')
      if(['PLACED','ACCEPTED'].includes(o.status)) node.insertAdjacentHTML('beforeend',' '+chip('Cancel','cancel',key))
      await refresh()
    }
  }
  watching.delete(key)
}
async function ask(t){
  if(!t.trim()||busy||paymentBusy||!agent||!p) return
  const original=t
  const match=findCity(t,cityNames)
  if(match){
    const {city,text}=match
    if(!['Bengaluru','Mumbai','Delhi','Pune','Hyderabad','Chennai'].includes(city)){
      if(agent.discoveryCity!==city)agent.setDiscoveryCity(city)
      t=text
    }else if(city!==p.city){
      pendingCity={city,text}
      modal('Switch to '+escape(city)+'?', '<p>Search in this city? Your current bag will be cleared if you switch. Your chat budget and restrictions stay active.</p>'+primary('Switch city and search','city-confirm')+chip('Keep current city','close'))
      return
    }else{
      if(agent.discoveryCity)agent.resetContext({keepLimits:true})
      t=text
    }
  }
  if(isApproval(t)&&agent.pending&&(!agent.pending.requires_second_confirmation||agent.second)){
    checkout();return
  }
  busy=true
  $('#composer .send').disabled=true
  close()
  $('#message').value=''
  if($('.hero')) feed.innerHTML=''
  bubble('user',original)
  history.unshift(original)
  history=history.slice(0,8)
  if(window.chatScope)try{localStorage.setItem('twiggy.chat.'+window.chatScope,JSON.stringify(history))}catch{}
  $('#recent').innerHTML=history.slice(0,8).map(x=>chip(x,'recall')).join('').replaceAll('class="chip"','')
  const node=bubble('reply','Checking…')
  node.id='live'
  const offset=trace.length
  try{
    agent.previous=agent.lastUser||''
    const r=await agent.turn(t,p,orders)
    node.textContent=r.text
    agent.lastReply=r.text
    if(r.regional){const link=document.createElement('a');link.className='regional-link';link.href='/web/india.html?v=20261228-context'+(agent.discoveryCity?'&city='+encodeURIComponent(r.regional.city):'')+(r.regional.dish?'&q='+encodeURIComponent(r.regional.dish):'');link.textContent=choose(agent.language,'Explore '+(r.regional.dish||r.regional.city)+' ↗',(r.regional.dish||r.regional.city)+' explore karo ↗',(r.regional.dish||r.regional.city)+' खोजें ↗');node.append(document.createElement('br'),link)
      const maps=document.createElement('a');maps.className='regional-link';maps.href='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent((r.regional.dish||(agent.constraints?.diet==='jain'?'Jain food restaurants':agent.constraints?.diet==='veg'?'vegetarian restaurants':'restaurants'))+' '+r.regional.city+' India');maps.target='_blank';maps.rel='noopener noreferrer';maps.textContent=choose(agent.language,'Search Maps near '+r.regional.city+' ↗',r.regional.city+' ke paas Maps par khojo ↗',r.regional.city+' के पास मैप पर खोजें ↗');node.append(document.createElement('br'),maps)}
    const source=document.createElement('p');source.className='engine-note';source.textContent=agent.mode==='llm'?(r.kind==='chat'?'Conversation by '+agent.provider:'Interpreted by '+agent.provider+' · commerce checks'):r.kind==='chat'?'Local conversation':'Local assistant · commerce checks';node.append(source)
    if(voice&&window.speechSynthesis){const utterance=new SpeechSynthesisUtterance(r.text);utterance.lang=agent.language==='hi'?'hi-IN':'en-IN';speechSynthesis.speak(utterance)}
    if(r.dishes) feed.insertAdjacentHTML('beforeend','<div class="grid">'+cards(r.dishes,true)+'</div>')
    if(r.preview) node.insertAdjacentHTML('beforeend',primary('Continue to payment · ₹'+r.preview.total,'approve',r.preview.confirmation_id)+chip('Not now','ask','No'))
    if(r.order) watch(r.order).catch(e=>toast(e.message))
    if(localStorage.member)try{await api('chat-history',{question:original.slice(0,400),answer:String(r.text).slice(0,2000)})}catch{toast('Chat history could not be saved. Your conversation can continue.')}
  }catch(e){node.textContent=e.message}
  finally{
    node.insertAdjacentHTML('beforeend','<details class="tool-detail"><summary class="meta">'+(trace.length-offset)+' tool calls</summary><pre>'+escape(trace.slice(offset).join('\n'))+'</pre></details>')
    // A turn is complete only when the bag, profile and location are rendered.
    // Keep the composer locked during refresh, including on slow connections.
    try{
      await refresh()
    }catch(e){
      toast('Could not refresh your bag: '+e.message)
    }finally{
      node.removeAttribute('id')
      busy=false
      $('#composer .send').disabled=false
      node.scrollIntoView({block:'nearest'})
    }
  }
}
function preferences(){
  const select=(k,values)=>'<label>'+k+'<select name="'+k+'">'+values.map(x=>'<option '+(p[k]===x?'selected':'')+'>'+x+'</option>').join('')+'</select></label>'
  modal('Food preferences','<form id="prefs"><button type="button" class="primary" id="gps">⌖ Use my current location</button><p id="gpsStatus">Location is used only after you choose to save it.</p>'+select('city',['Bengaluru','Mumbai','Delhi','Pune','Hyderabad','Chennai'])+select('diet',['veg','jain','eggetarian','nonveg'])+
    '<label>Delivery address<input name="address" required maxlength="160" value="'+escape(p.address)+'"></label><div class="row">'+['lat','lng'].map(k=>'<label>'+k+' (optional)<input name="'+k+'" type="number" step="any" value="'+(p[k]??'')+'"></label>').join('')+'</div><p>ETA uses your coordinates or city centre. Changing city or incompatible limits clears the bag.</p><label>Budget in ₹<input type="number" name="budget" required min="1" max="100000" value="'+p.budget+'"></label>Allergens to avoid<br>'+
    ['peanut','tree_nut','egg','dairy','shellfish','gluten','soy'].map(a=>'<label style="display:inline-block;margin-right:12px"><input style="width:auto" type="checkbox" name="allergens" value="'+a+'" '+(p.allergens.includes(a)?'checked':'')+'> '+a+'</label>').join('')+'<button class="primary">Save preferences</button></form>')
  const form=$('#prefs')
  form.elements.city.onchange=()=>{form.elements.lat.value='';form.elements.lng.value='';form.elements.address.value=p.addresses?.[form.elements.city.value]||'City centre'}
  $('#gps').onclick=()=>{
    if(!navigator.geolocation){$('#gpsStatus').textContent='GPS unavailable. Choose your city manually.';return}
    $('#gpsStatus').textContent='Waiting for location permission…'
    navigator.geolocation.getCurrentPosition(async pos=>{
      if(!dialog.open||!$('#prefs'))return
      try{const {latitude:lat,longitude:lng}=pos.coords;const data=await api('location/resolve',{lat,lng})
        if(!data.supported){$('#gpsStatus').textContent='Outside the six ordering-demo cities. Use Explore India for discovery.';return}
        form.elements.city.value=data.city;form.elements.lat.value=lat.toFixed(5);form.elements.lng.value=lng.toFixed(5);form.elements.address.value=p.addresses?.[data.city]||'Current location'
        $('#gpsStatus').textContent='Detected '+data.city+'. Review address and save.'
      }catch(e){$('#gpsStatus').textContent=e.message}
    },()=>{if($('#gpsStatus'))$('#gpsStatus').textContent='Location unavailable or denied. Choose your city manually.'},{timeout:10000,maximumAge:60000})
  }
  $('#prefs').onsubmit=async e=>{
    e.preventDefault()
    const data=new FormData(e.target),body=Object.fromEntries(data)
    body.allergens=data.getAll('allergens')
    body.display_name=p.display_name||'';body.addresses={...(p.addresses||{}),[body.city]:body.address}
    body.lat||=null
    body.lng||=null
    try{
      await api('profile',body,'PUT')
      close()
      agent.resetContext()
      await refresh()
      await welcome()
    }catch(e){toast(e.message)}
  }
}
function checkout(){
  if(!agent.pending)return toast('Review your bag first')
  const preview=agent.pending
  if(agent.discoveryCity||!agent.permitsCart(cart))return toast('Review your current city and food preferences first.')
  const online=razorpayEnabled&&!!localStorage.member
  const note=online?'Razorpay opens a separate test checkout. No real charges.':
    razorpayEnabled?'Sign in before using Razorpay Test.':'Razorpay Test is unavailable on this server.'
  const lines=preview.items.map(x=>'<p>'+x.quantity+' × '+escape(x.name)+' · '+escape(x.restaurant)+'</p>').join('')
  modal('Payment & confirmation',lines+'<p>₹'+preview.total+' · '+preview.eta_minutes+' min estimate · '+escape(p.address)+'</p><p>'+note+'</p>'+
    '<form id="pay"><label>Payment method<select required name="method">'+
    (online?'<option value="razorpay_test">Razorpay Test · open checkout</option>':'<option value="">Choose a simulation</option>')+
    '<option value="demo_upi">UPI simulation</option><option value="demo_card">Card simulation</option><option value="demo_cod">Cash on delivery simulation</option></select></label>'+
    '<p id="payHint"></p><button type="submit" class="primary"></button></form>')
  const methodField=$('#pay select')
  function updateMethod(){
    const gateway=methodField.value==='razorpay_test'
    $('#payHint').textContent=gateway?'Use test details only.':'Simulation places a demo order directly. No payment will be collected.'
    $('#pay button').textContent=(gateway?'Open Razorpay Test':'Confirm simulated order')+' · ₹'+preview.total
    $('#pay button').disabled=!methodField.value
  }
  methodField.onchange=updateMethod
  updateMethod()
  $('#pay').onsubmit=async e=>{
    e.preventDefault();if(paymentBusy)return
    const method=new FormData(e.target).get('method')
    if(!method||preview!==agent.pending)return toast('Review your bag again.')
    if(method==='razorpay_test'){sessionStorage.setItem('twiggy.test.checkout',JSON.stringify({confirmation_id:preview.confirmation_id,second_confirmation:!!agent.second}));location.assign('/payment');return}
    paymentBusy=true;e.submitter.disabled=true
    try{const order=await api('checkout/demo',{confirmation_id:preview.confirmation_id,method,second_confirmation:!!agent.second});agent.pending=null;close();bubble('reply','Demo order placed · ₹'+order.total+' · '+order.payment_method.replace('demo_','').toUpperCase()+'. No money charged.');await refresh();watch(order).catch(e=>toast(e.message))}
    catch(e){toast(e.message)}
    finally{paymentBusy=false;if(e.submitter)e.submitter.disabled=false}
  }
}
function account(){
  location.assign('/profile')
}
async function browse(){
  if(agent.discoveryCity){location.href='/web/india.html?v=20261228-context&city='+encodeURIComponent(agent.discoveryCity);return}
  modal('Explore '+p.city,'<input id="query" placeholder="Search dishes, cuisines or restaurants"><p>Within your preferences · Photos are illustrative</p><div id="menu" class="grid"></div>')
  const {dishes}=await agent.call('search_restaurants',{limit:500})
  const render=()=>$('#menu').innerHTML=cards(dishes.filter(x=>agent.permits(x)&&(!agent.constraints||cart.total+x.price<=agent.constraints.cap)&&(x.name+' '+x.cuisine+' '+x.restaurant).toLowerCase().includes($('#query').value.toLowerCase())))||'No matches within your current limits'
  if($('#query')){ $('#query').oninput=render;render() }
}
document.onclick=async e=>{
  const b=e.target.closest('[data-act]')
  if(!b) return
  const {act:a,v}=b.dataset
  if(busy&&a!=='close') return
  try{
    if(a==='close') close()
    if(a==='guidebag'){if(matchMedia('(max-width:780px)').matches){$('aside').classList.add('open');$('#shade').classList.add('show')}else{$('aside').setAttribute('tabindex','-1');$('aside').focus()}}
    if(a==='nav'||a==='bag'){ $(a==='nav'?'nav':'aside').classList.add('open');$('#shade').classList.add('show') }
    if(a==='theme'){const modes=['system','light','dark'];const next=modes[(modes.indexOf(localStorage.getItem('genie.theme')||'light')+1)%3];localStorage.setItem('genie.theme',next);theme()}
    if(a==='developer'){const on=localStorage.getItem('genie.dev')==='on';localStorage.setItem('genie.dev',on?'off':'on');devMode()}
    if(a==='savedchat'){
      if(!localStorage.member){modal('Saved chats','<p>Sign in to review your saved conversations on any device.</p><a href="/">Go to sign in</a>');return}
      const {turns}=await api('chat-history')
      modal('Saved chats','<p>Last 50 conversation turns. Past messages are read-only; they never replay orders.</p>'+turns.slice().reverse().map(x=>'<div class="panel"><b>'+escape(x.question)+'</b><p>'+escape(x.answer)+'</p></div>').join('')+(turns.length?'':'<p>No saved chats yet.</p>'))
    }
    if(a==='clearhistory'){
      if(localStorage.member)await api('chat-history',undefined,'DELETE')
      history=[];if(window.chatScope)localStorage.removeItem('twiggy.chat.'+window.chatScope);$('#recent').textContent='No recent searches';toast('Recent searches and saved chats cleared')
    }
    if(a==='profile') preferences()
    if(a==='city-confirm'&&pendingCity){const {city,text}=pendingCity;pendingCity=null;await api('profile',{...p,city,address:p.addresses?.[city]||'City centre',lat:null,lng:null},'PUT');agent.resetContext({keepLimits:true});close();await refresh();await ask(text)}
    if(a==='account') account()
    if(a==='out'){await api('logout',{});delete localStorage.token;delete localStorage.member;location.reload()}
    if(a==='trace') modal('MCP activity','<pre>'+escape(trace.slice().reverse().join('\n\n'))+'</pre>')
    if(a==='chat'||a==='recall'){close();$('#message').focus();if(v) $('#message').value=v}
    if(a==='new'){close();agent.resetContext();await refresh();await welcome()}
    if(a==='browse') await browse()
    if(a==='dish'){
      const x=seen[v]
      modal(escape(x.name),photo(x)+'<p>'+escape(x.restaurant)+' · '+x.eta_minutes+' min · '+x.veg_type+(x.jain_friendly?' · Jain friendly':'')+'<br>Spice '+x.spice_level+'/5 · Allergens: '+escape(x.allergens.join(', ')||'none listed')+'<br>Illustrative photo. Verify ingredients with the kitchen.</p>'+primary('Add to bag · ₹'+x.price,'add',v))
    }
    if(a==='add'||a==='set'){
      const [dish_id,q]=v.split(':')
      close()
      const current=cart.items.find(x=>x.id===dish_id)
      const selected=current||seen[dish_id]
      const reducing=a==='set'&&current&&Number(q)<=current.quantity
      if(!reducing&&agent.discoveryCity)return toast('This city is discovery-only. Switch to an ordering city first.')
      if(!reducing&&agent.constraints){
        if(!selected||!agent.permits(selected)||!agent.permitsCart(cart)||cart.total+selected.price*(a==='set'?Number(q)-(current?.quantity||0):1)>agent.constraints.cap)return toast('This conflicts with your last request. Remove conflicting items or start a new chat.')
      }
      agent.pending=null
      await agent.call('add_to_cart',{dish_id,...(a==='set'?{mode:'set',quantity:Number(q)}:{})})
      await refresh()
      if(a==='add') toast('Added to your bag')
    }
    if(a==='ask') await ask(v)
    if(a==='approve'){
      if(agent.pending?.confirmation_id!==v) return toast('Review the current bag first')
      if(agent.pending.requires_second_confirmation&&!agent.second){await ask('Yes')}else checkout()
    }
    if(a==='orders'){
      await refresh()
      modal('My orders',orders.map(o=>'<div class="panel"><b>'+escape(o.items.map(x=>x.name).join(', '))+'</b><p>₹'+o.total+' · '+o.status+' · #'+o.order_id+'</p>'+chip('Track','track',o.order_id)+'</div>').join('')||'No orders yet.')
    }
    if(a==='track'){close();await watch(await agent.call('track_order',{order_id:v}))}
    if(a==='cancel'){await agent.call('cancel_order',{order_id:v});toast('Order cancelled')}
    if(a==='voice'){voice=!voice;toast('Spoken replies '+(voice?'on':'off'))}
    if(a==='mic'){
      const SR=window.SpeechRecognition||window.webkitSpeechRecognition
      if(!SR) return toast('Use a browser with speech recognition')
      const mic=new SR()
      mic.lang=sessionStorage.getItem('twiggy.voice.lang')||localStorage.getItem('twiggy.voice.lang')||'en-IN'
      mic.onresult=e=>$('#message').value=e.results[0][0].transcript
      mic.onerror=e=>toast(e.error)
      mic.start()
      toast('Listening…')
    }
  }catch(e){toast(e.message)}
}
$('#composer').onsubmit=e=>{e.preventDefault();ask($('#message').value).catch(e=>toast(e.message))}
function devMode(){const on=localStorage.getItem('genie.dev')==='on';document.documentElement.dataset.developer=on?'on':'off';$('#developer').textContent='Tool details · '+(on?'on':'off')}
devMode()
function theme(){
  const mode=localStorage.getItem('genie.theme')||(localStorage.getItem('night')==='1'?'dark':'light')
  document.documentElement.dataset.theme=mode==='system'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):mode
  $('#theme').textContent='Appearance · '+mode
}
theme()
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',theme)
async function init(){
  if(!token) token=localStorage.token=(await api('eval/token',{})).token
  agent=new Genie(token,'',(n,args,ms,err)=>{if($('#live')) $('#live').textContent='✦ '+n.replaceAll('_',' ')+' · '+ms+' ms';trace.push(n+' · '+ms+' ms '+(err?'blocked':'ok')+'\n'+JSON.stringify(args))})
  try{const health=await (await fetch('/system/status',{cache:'no-store'})).json();$('#engine').textContent=health.planner.configured?'LLM configured · '+health.planner.provider:'Local assistant · AI not configured';razorpayEnabled=health.payment==='razorpay_test';if(health.planner.configured)agent.interpret=text=>api('genie/interpret',{text,previous:(agent.previous||'').slice(0,400),previous_reply:(agent.lastReply||'').slice(0,700),context:JSON.stringify({city:agent.discoveryCity||p?.city,limits:agent.constraints}).slice(0,1000)})}catch{$('#engine').textContent='Planner status unavailable'}
  try{await refresh()}catch(e){
    if(e.message==='Sign in required'){delete localStorage.token;delete localStorage.member;return location.reload()}
    throw e
  }
  try{const loc=await (await fetch('/system/locations')).json();cityNames=[...new Set([...cityNames,...loc.discovery])]}catch{}
  await welcome()
  if(localStorage.member)try{const {turns}=await api('chat-history');history=turns.slice().reverse().map(x=>x.question).slice(0,8)}catch{}
  $('#recent').innerHTML=history.slice(0,8).map(x=>chip(x,'recall')).join('')
  setInterval(()=>{if(!busy&&!dialog.open&&!document.hidden)refresh().catch(()=>{})},8000)
  const q=sessionStorage.getItem('twiggy.genie.prompt')||new URLSearchParams(location.search).get('q')
  sessionStorage.removeItem('twiggy.genie.prompt')
  if(q)await ask(q.slice(0,400))
  else if(new URLSearchParams(location.search).has('location'))preferences()
}
init().catch(e=>toast(e.message))
