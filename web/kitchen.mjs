import {Genie} from './agent.mjs'
const $=s=>document.querySelector(s)
const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const paths={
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
let token=localStorage.token,agent,p,cart,orders,busy=false,voice=false,timer,history=[],trace=[],seen={},watching=new Set()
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
  const index=[/paneer/i,/dosa|idli|medu/i,/biryani|rice/i,/noodle|chinese/i,/pizza/i,/dal|curry|thali|chole|chicken/i,/jamun|dessert|custard|brownie|rasmalai/i,/salad|healthy/i].findIndex(r=>r.test(x.name+' '+x.cuisine))
  const n=index<0?8:index
  return '<div class="photo" style="background-position:'+n%3*50+'% '+Math.floor(n/3)*50+'%">'+inside+'</div>'
}
function cards(list){
  return list.map(x=>{
    seen[x.id]=x
    return '<article data-act="dish" data-v="'+x.id+'">'+photo(x,'<span class="star">★ '+x.rating+'</span>')+
    '<div class="info"><div class="name">'+escape(x.name)+'</div><div class="meta">'+escape(x.restaurant)+'<br>'+x.eta_minutes+' min · '+x.veg_type+' · '+x.spice_level+'/5 heat</div><div class="row"><b>₹'+x.price+'</b><button class="add" title="Add '+escape(x.name)+'" data-act="add" data-v="'+x.id+'">+</button></div></div></article>'
  }).join('')
}
const chip=(t,a='ask',v=t)=>'<button class="chip" data-act="'+a+'" data-v="'+escape(v)+'">'+escape(t)+'</button>'
const primary=(t,a,v='')=>'<button class="primary" data-act="'+a+'" data-v="'+v+'">'+t+'</button>'
async function welcome(){
  feed.innerHTML=$('#welcome').innerHTML
  const hour=Number(new Date().toLocaleString('en-GB',{timeZone:'Asia/Kolkata',hour:'2-digit',hourCycle:'h23'}))
  const meal=hour<11?'Breakfast':hour<16?'Lunch':hour<19?'Snacks':'Dinner'
  $('#chips').innerHTML=chip('🔥  Something spicy','ask','Show something spicy')+chip('₹  Under 300','ask','Show dishes under ₹300')+chip('◷  In 30 min','ask','Show meals in 30 minutes')+chip('✦  '+meal,'ask','Suggest '+(meal==='Snacks'?'chaat':meal==='Breakfast'?'dosa':meal))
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
  $('#location').textContent=p.city
  $('#identity').textContent=localStorage.member?'My account':'Guest · Sign in'
  $('#count').textContent=$('#qty').textContent=cart.items.reduce((n,x)=>n+x.quantity,0)
  $('#items').innerHTML=cart.total?'<b>'+escape(cart.items[0].restaurant)+'</b>'+cart.items.map(x=>'<div class="line">'+photo(x)+'<div class="space"><b>'+escape(x.name)+'</b><br>'+chip('−','set',x.id+':'+(x.quantity-1))+' '+x.quantity+' '+chip('+','set',x.id+':'+(x.quantity+1))+'</div>₹'+x.quantity*x.price+'</div>').join('')+'<div class="row"><h2>Total</h2><b>₹'+cart.total+'</b></div>'+cart.eta_minutes+' min · '+escape(p.address)+primary('Review order →','ask','Review'):empty
  $('#safety').innerHTML='<div class="panel"><div class="row"><b>Order budget</b> ₹'+cart.total+' / ₹'+p.budget+'</div><progress value="'+cart.total+'" max="'+p.budget+'"></progress><div class="meta">₹'+(p.budget-cart.total)+' remaining</div></div><div class="panel"><div class="row"><b>✓  Food preferences</b><button data-act="profile">Edit</button></div>'+({veg:'Vegetarian',jain:'Jain',nonveg:'Non-vegetarian',eggetarian:'Eggetarian'}[p.diet])+'<div class="meta">'+(p.allergens.length?'Avoid '+escape(p.allergens.join(', ')):'No allergies set')+'</div></div>'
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
  if(!t.trim()||busy) return
  busy=true
  close()
  $('#message').value=''
  if($('.hero')) feed.innerHTML=''
  bubble('user',t)
  history.unshift(t)
  $('#recent').innerHTML=history.slice(0,8).map(x=>chip(x,'recall')).join('').replaceAll('class="chip"','')
  const node=bubble('reply','Checking…')
  node.id='live'
  const offset=trace.length
  try{
    const r=await agent.turn(t,p,orders)
    node.textContent=''
    for(const word of r.text.split(' ')){
      node.textContent+=word+' '
      await new Promise(resolve=>setTimeout(resolve,24))
    }
    if(voice&&window.speechSynthesis) speechSynthesis.speak(new SpeechSynthesisUtterance(r.text))
    if(r.dishes) feed.insertAdjacentHTML('beforeend','<div class="grid">'+cards(r.dishes)+'</div>')
    if(r.preview) node.insertAdjacentHTML('beforeend',primary('Yes, confirm ₹'+r.preview.total,'approve',r.preview.confirmation_id)+chip('Not now','ask','No'))
    if(r.order) watch(r.order).catch(e=>toast(e.message))
  }catch(e){node.textContent=e.message}
  finally{
    node.insertAdjacentHTML('beforeend','<details><summary class="meta">'+(trace.length-offset)+' tool calls</summary><pre>'+escape(trace.slice(offset).join('\n'))+'</pre></details>')
    node.removeAttribute('id')
    busy=false
    node.scrollIntoView({block:'nearest'})
    await refresh()
  }
}
function preferences(){
  const select=(k,values)=>'<label>'+k+'<select name="'+k+'">'+values.map(x=>'<option '+(p[k]===x?'selected':'')+'>'+x+'</option>').join('')+'</select></label>'
  modal('Food preferences','<form id="prefs">'+select('city',['Bengaluru','Mumbai','Delhi','Pune','Hyderabad','Chennai'])+select('diet',['veg','jain','eggetarian','nonveg'])+
    '<label>Delivery address<input name="address" required maxlength="160" value="'+escape(p.address)+'"></label><div class="row">'+['lat','lng'].map(k=>'<label>'+k+' (optional)<input name="'+k+'" type="number" step="any" value="'+(p[k]??'')+'"></label>').join('')+'</div><p>ETA uses your coordinates or city centre. Changing city or incompatible limits clears the bag.</p><label>Budget in ₹<input type="number" name="budget" required min="1" max="100000" value="'+p.budget+'"></label>Allergens to avoid<br>'+
    ['peanut','tree_nut','egg','dairy','shellfish','gluten','soy'].map(a=>'<label style="display:inline-block;margin-right:12px"><input style="width:auto" type="checkbox" name="allergens" value="'+a+'" '+(p.allergens.includes(a)?'checked':'')+'> '+a+'</label>').join('')+'<button class="primary">Save preferences</button></form>')
  $('#prefs').onsubmit=async e=>{
    e.preventDefault()
    const data=new FormData(e.target),body=Object.fromEntries(data)
    body.allergens=data.getAll('allergens')
    body.lat||=null
    body.lng||=null
    try{
      await api('profile',body,'PUT')
      close()
      agent.pending=null
      agent.choices=[]
      agent.constraints=null
      await refresh()
      await welcome()
    }catch(e){toast(e.message)}
  }
}
function account(){
  modal('Your account',localStorage.member?primary('Sign out','out'):'<p>The owner can see your email, registration date, successful login count and last login time. Guest orders stay separate.</p><form id="auth"><label>Email<input required name="email" type="email"></label><label>Password<input required name="password" type="password" minlength="8"></label><button class="primary" value="login">Sign in</button><button value="signup">Create account</button></form>')
  if($('#auth')) $('#auth').onsubmit=async e=>{
    e.preventDefault()
    try{
      localStorage.token=(await api(e.submitter.value,Object.fromEntries(new FormData(e.target)))).token
      localStorage.member=1
      location.reload()
    }catch(e){toast(e.message)}
  }
}
async function browse(){
  modal('Explore '+p.city,'<input id="query" placeholder="Search dishes, cuisines or restaurants"><p>Within your preferences · Photos are illustrative</p><div id="menu" class="grid"></div>')
  const {dishes}=await agent.call('search_restaurants',{limit:500})
  const render=()=>$('#menu').innerHTML=cards(dishes.filter(x=>(x.name+' '+x.cuisine+' '+x.restaurant).toLowerCase().includes($('#query').value.toLowerCase())))||'No matches'
  if($('#query')){ $('#query').oninput=render;render() }
}
document.onclick=async e=>{
  const b=e.target.closest('[data-act]')
  if(!b) return
  const {act:a,v}=b.dataset
  if(busy&&a!=='close') return
  try{
    if(a==='close') close()
    if(a==='nav'||a==='bag'){ $(a==='nav'?'nav':'aside').classList.add('open');$('#shade').classList.add('show') }
    if(a==='profile') preferences()
    if(a==='account') account()
    if(a==='out'){await api('logout',{});delete localStorage.token;delete localStorage.member;location.reload()}
    if(a==='trace') modal('MCP activity','<pre>'+escape(trace.slice().reverse().join('\n\n'))+'</pre>')
    if(a==='chat'||a==='recall'){close();$('#message').focus();if(v) $('#message').value=v}
    if(a==='new'){close();agent.pending=null;agent.choices=[];agent.constraints=null;await welcome()}
    if(a==='browse') await browse()
    if(a==='dish'){
      const x=seen[v]
      modal(escape(x.name),photo(x)+'<p>'+escape(x.restaurant)+' · '+x.eta_minutes+' min · '+x.veg_type+(x.jain_friendly?' · Jain friendly':'')+'<br>Spice '+x.spice_level+'/5 · Allergens: '+escape(x.allergens.join(', ')||'none listed')+'<br>Illustrative photo. Verify ingredients with the kitchen.</p>'+primary('Add to bag · ₹'+x.price,'add',v))
    }
    if(a==='add'||a==='set'){
      const [dish_id,q]=v.split(':')
      close()
      agent.pending=null
      await agent.call('add_to_cart',{dish_id,...(a==='set'?{mode:'set',quantity:Number(q)}:{})})
      await refresh()
      if(a==='add') toast('Added to your bag')
    }
    if(a==='ask') await ask(v)
    if(a==='approve'){
      if(agent.pending?.confirmation_id!==v) return toast('Review the current bag first')
      b.disabled=true
      await ask('Yes')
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
      mic.lang='en-IN'
      mic.onresult=e=>$('#message').value=e.results[0][0].transcript
      mic.onerror=e=>toast(e.error)
      mic.start()
      toast('Listening…')
    }
  }catch(e){toast(e.message)}
}
$('#composer').onsubmit=e=>{e.preventDefault();ask($('#message').value).catch(e=>toast(e.message))}
async function init(){
  if(!token) token=localStorage.token=(await api('eval/token',{})).token
  agent=new Genie(token,'',(n,args,ms,err)=>{if($('#live')) $('#live').textContent='✦ '+n.replaceAll('_',' ')+' · '+ms+' ms';trace.push(n+' · '+ms+' ms '+(err?'blocked':'ok')+'\n'+JSON.stringify(args))})
  if(location.protocol!=='file:'&&token!=='offline') agent.suggest=text=>api('suggest',{text})
  try{await refresh()}catch(e){
    if(e.message==='Sign in required'){delete localStorage.token;delete localStorage.member;return location.reload()}
    throw e
  }
  await welcome()
}
init().catch(e=>toast(e.message))
