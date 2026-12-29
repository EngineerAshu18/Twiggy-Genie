const $=id=>document.getElementById(id)
const token=()=>localStorage.getItem('token')||''
const set=(id,value)=>{$(id).textContent=value}
async function api(path,method='GET',body){
  const r=await fetch('/api/'+path,{method,cache:'no-store',headers:{Authorization:'Bearer '+token(),'Content-Type':'application/json'},body:JSON.stringify(body)})
  const data=await r.json()
  if(!r.ok){const err=new Error(typeof data.detail==='string'?data.detail:data.error||'Unable to complete request.');err.status=r.status;throw err}
  return data
}
function theme(){
 const mode=localStorage.getItem('genie.theme')||(localStorage.getItem('night')==='1'?'dark':'light')
 const dark=mode==='dark'||(mode==='system'&&matchMedia('(prefers-color-scheme: dark)').matches)
 document.documentElement.dataset.theme=dark?'dark':'light';set('theme',dark?'☀ Light':'☾ Dark')
}
theme()
$('theme').onclick=()=>{const mode=document.documentElement.dataset.theme==='dark'?'light':'dark';localStorage.setItem('genie.theme',mode);localStorage.setItem('night',mode==='dark'?'1':'0');theme()}
const formatDate=t=>t?new Date(t*1000).toLocaleDateString('en-IN',{dateStyle:'medium'}):'Not recorded'
function render(a){
 const p=a.profile
 const name=p.display_name?.trim()||'Your account'
 set('name',name);set('email',a.email);set('avatar',Array.from(name)[0].toUpperCase());set('provider',a.provider==='Google'?'Google account':'Email account')
 $('displayName').value=p.display_name||'';$('emailInput').value=a.email
 set('city',p.city);set('address',p.address);set('diet',({veg:'Vegetarian',nonveg:'Non-vegetarian',jain:'Jain',eggetarian:'Eggetarian'})[p.diet]||p.diet)
 set('allergens',p.allergens.join(', ').replaceAll('_',' ')||'None specified');set('budget','₹'+p.budget);set('joined',formatDate(a.joined));set('lastLogin',formatDate(a.last_login));set('method',a.provider);set('orders',a.order_count)
 $('loading').hidden=true;$('guest').hidden=true;$('profileContent').hidden=false
}
function guest(){ $('loading').hidden=true;$('profileContent').hidden=true;$('guest').hidden=false;localStorage.removeItem('member') }
async function load(){if(!token())return guest();try{render(await api('account'));localStorage.setItem('member','yes')}catch(e){if(e.status===401){localStorage.removeItem('token');guest()}else if(e.status===403)guest();else{$('loading').hidden=true;set('error','Unable to load your account. Refresh to retry.')}}}
$('nameForm').onsubmit=async e=>{e.preventDefault();$('saveName').disabled=true;set('saveStatus','Saving…');try{render(await api('account','PATCH',{display_name:$('displayName').value.trim()}));set('saveStatus','Name saved successfully.')}catch(e){set('saveStatus',e.message)}finally{$('saveName').disabled=false}}
$('logout').onclick=async()=>{$('logout').disabled=true;try{await api('logout','POST',{});localStorage.removeItem('token');localStorage.removeItem('member');location.replace('/')}catch(e){if(e.status===401){localStorage.removeItem('token');localStorage.removeItem('member');location.replace('/')}else{set('error',e.message);$('logout').disabled=false}}}
window.addEventListener('storage',e=>{if(e.key==='token')location.reload()})
load()
