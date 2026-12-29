'use strict'
const el=id=>document.getElementById(id)
let secret='',offset=0,timer,version=0
const date=n=>n?new Date(n*1000).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'}):'—'
function lock(){
  version++
  clearTimeout(timer)
  secret=el('key').value=''
  el('rows').replaceChildren()
  for(const id of ['registered','unique','total','message'])el(id).textContent=''
  el('report').hidden=el('lock').hidden=true
  el('gate').hidden=false
}
async function load(page){
  const current=++version
  el('message').textContent=''
  try{
    const r=await fetch('/owner/report?offset='+page,{cache:'no-store',redirect:'error',headers:{Authorization:'Bearer '+secret}})
    if(!r.ok)throw new Error(r.status===429?'Please try again later.':r.status===404?'Owner reports are disabled or unavailable on this server.':r.status===401?'Use the owner key configured on this server.':'Could not load the report. Try again.')
    const data=await r.json()
    if(current!==version)return
    offset=page
    el('rows').replaceChildren()
    for(const id of ['registered','unique','total'])el(id).textContent=data[id]
    for(const x of data.rows){
      const tr=el('rows').insertRow()
      for(const val of [x.email,date(x.joined),x.logins,date(x.last)])tr.insertCell().textContent=val
    }
    el('prev').disabled=!page
    el('next').disabled=page+50>=data.registered
    el('gate').hidden=true
    el('lock').hidden=el('report').hidden=false
  }catch(e){
    if(current!==version)return
    lock()
    el('message').textContent=e.message
  }
}
el('access').onsubmit=e=>{
  e.preventDefault()
  if(!window.isSecureContext){el('message').textContent='Use HTTPS or localhost.';return}
  secret=el('key').value.trim()
  el('key').value=''
  clearTimeout(timer)
  timer=setTimeout(lock,300000)
  load(0)
}
el('lock').onclick=lock
el('prev').onclick=()=>load(Math.max(0,offset-50))
el('next').onclick=()=>load(offset+50)
el('reload').onclick=()=>load(offset)
window.addEventListener('pagehide',lock)

el('csv').onclick=async()=>{
  try{
    const r=await fetch('/owner/events.csv',{cache:'no-store',headers:{Authorization:'Bearer '+secret}})
    if(!r.ok)throw Error('Export unavailable')
    const url=URL.createObjectURL(await r.blob()),a=document.createElement('a')
    a.href=url;a.download='twiggy-account-events.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
  }catch(e){el('message').textContent=e.message}
}
