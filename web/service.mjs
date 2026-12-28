// Storefront transport. Keep tokens out of URLs, logs and model prompts.
let token=localStorage.token
export const demo=false
export const signedIn=()=>!!localStorage.member
async function api(path,body,method=body?'POST':'GET',signal=AbortSignal.timeout(25000)){
  const response=await fetch('/api/'+path,{
    method,signal,cache:'no-store',
    headers:{'Content-Type':'application/json',Authorization:'Bearer '+(token||'')},
    body:JSON.stringify(body)
  })
  const r=await response.json().catch(()=>({}))
  if(!response.ok){
    const error=new Error(r.detail?.[0]?.msg||r.detail||r.error||'Unable to connect. Please retry.')
    error.status=response.status
    throw error
  }
  return r
}
export async function load(){
  if(!token)token=localStorage.token=(await api('eval/token',{})).token
  try{
    const [user,menu]=await Promise.all([api('me'),api('discover')])
    return {...user,list:menu.dishes}
  } catch(err){
    if(err.status===401){delete localStorage.token;delete localStorage.member;token=null;throw Error('Session ended. Reload to start fresh or sign in again.')}
    throw err
  }
}
export async function account(mode,body){
  const result=await api(mode,body)
  if(mode==='logout'){
    delete localStorage.token
    delete localStorage.member
  }else{
    localStorage.token=result.token
    localStorage.member='yes'
    history.replaceState(null,'',location.pathname+location.search+'#open-account')
  }
  location.reload()
}
export const profile=p=>api('profile',p,'PUT')
export const me=()=>api('me')
export const suggest=text=>api('suggest',{text},'POST',AbortSignal.timeout(5600))
export const call=(tool,args={})=>api('commerce/'+tool,args)
export const bag=(items,expected)=>api('bag',{items,expected},'PUT')
export async function track(order,signal,update){
  const res=await fetch('/api/events/'+order.order_id,{signal,headers:{Authorization:'Bearer '+token}})
  if(!res.ok)throw Error('Could not load tracking')
  let buffer=''
  for await (const text of res.body.pipeThrough(new TextDecoderStream())){
    buffer+=text
    const blocks=buffer.split('\n\n')
    buffer=blocks.pop()
    for(const chunk of blocks)if(chunk.startsWith('data: '))update(JSON.parse(chunk.slice(6)))
  }
}

export const demoCheckout=body=>api('checkout/demo',body)
