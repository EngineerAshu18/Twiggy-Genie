// Private, device-only demonstration. Uses the same catalog, filters and components.
export const demo=true
export const signedIn=()=>false
export const account=()=>{}
export const suggest=async()=>({})
const storage='twiggy.local.v2'
let state=JSON.parse(localStorage.getItem(storage)||'null')||{profile:{city:'Bengaluru',budget:500,diet:'veg',address:'City centre',allergens:[]},cart:{items:[],total:0},orders:[]}
let data,menu=[],approval
function save(){localStorage.setItem(storage,JSON.stringify(state))}
function select(p){
  return data[p.city].filter(x=>x.price<=p.budget&&!x.allergens.some(a=>p.allergens.includes(a))&&(
    p.diet==='nonveg'||(p.diet==='eggetarian'?x.veg_type!=='nonveg':x.veg_type==='veg'&&(p.diet!=='jain'||x.jain_friendly))))
}
function status(o){
  if(o.status!=='CANCELLED')o.status=['PLACED','ACCEPTED','PREPARING','OUT_FOR_DELIVERY','DELIVERED'][Math.min(4,Math.max(0,Math.floor((Date.now()/1000-o.created)/20)))]
  return o
}
export async function me(){
  state.orders.forEach(status)
  return structuredClone(state)
}
export async function load(){
  if(!data)data=await (await fetch('/web/menus.json')).json()
  menu=select(state.profile)
  return {...await me(),list:menu}
}
export async function profile(p){
  const next=select(p)
  if(p.city!==state.profile.city||state.cart.total>p.budget||!state.cart.items.every(i=>next.some(x=>x.id===i.id)))state.cart={items:[],total:0}
  state.profile=p
  approval=null
  save()
}
export async function bag(lines){
  const items=Object.entries(lines).map(([id,quantity])=>{
    const x=menu.find(d=>d.id===id)
    if(!x||quantity<1||quantity>99)throw Error('This selection is unavailable.')
    return {...x,quantity}
  })
  if(new Set(items.map(x=>x.restaurant_id)).size>1)throw Error('Choose one kitchen.')
  const total=items.reduce((s,x)=>s+x.price*x.quantity,0)
  if(total>state.profile.budget)throw Error('Over budget. Reduce quantity or edit your budget.')
  state.cart={items,total,eta_minutes:Math.max(0,...items.map(x=>x.eta_minutes)),requires_second_confirmation:total>2000}
  approval=null
  save()
  return structuredClone(state.cart)
}
export async function call(name,args={}){
  if(name==='preview_order'){
    if(!state.cart.total)throw Error('Empty bag')
    return approval={...state.cart,confirmation_id:crypto.randomUUID(),expires_at:Date.now()/1000+300}
  }
  if(name==='place_order'){
    if(!approval||approval.confirmation_id!==args.confirmation_id||approval.expires_at<Date.now()/1000||approval.requires_second_confirmation&&!args.second_confirmation)throw Error('Review your order again.')
    const o={...state.cart,status:'PLACED',address:state.profile.address,created:Date.now()/1000,order_id:crypto.randomUUID().slice(0,8)}
    state.orders.unshift(o)
    await bag({})
    return structuredClone(o)
  }
  const o=state.orders.find(x=>x.order_id===args.order_id)
  if(!o)throw Error('Order not found.')
  if(name==='cancel_order'){
    if(!['PLACED','ACCEPTED'].includes(status(o).status))throw Error('The cancellation window has closed.')
    o.status='CANCELLED'
    save()
  }
  return structuredClone(status(o))
}
export function track(o,signal,update){
  const id=setInterval(()=>{
    const item=state.orders.find(i=>i.order_id===o.order_id)
    if(status(item).status!==o.status){o=structuredClone(item);update(o)}
    if(['CANCELLED','DELIVERED'].includes(o.status))clearInterval(id)
  },1000)
  signal.addEventListener('abort',()=>clearInterval(id),{once:true})
}
