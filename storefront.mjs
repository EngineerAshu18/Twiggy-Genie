import assert from 'node:assert/strict'
import {findDishes,parse,photos,baseName} from './web/search.mjs'
const base=process.env.BASE||'http://127.0.0.1:8011'
async function api(path,body,expected=200,method=body?'POST':'GET'){
  const res=await fetch(base+path,{method,body:body?JSON.stringify(body):undefined,headers:{'Content-Type':'application/json',Authorization:'Bearer '+key}})
  const data=await res.json()
  assert.equal(res.status,expected,JSON.stringify(data).slice(0,150))
  return data
}
let key=''
assert.equal((await api('/healthz')).dishes,3000)
await api('/api/discover',null,401)
await api('/api/eval/token',{city:'Kochi'},422)
const cities=['Delhi','Pune','Mumbai','Chennai','Hyderabad','Bengaluru']
for(const city of cities){
  key=(await api('/api/eval/token',{city,diet:'nonveg',budget:5000})).token
  const {dishes}=await api('/api/discover')
  assert(dishes.length>0)
  assert(dishes.every(x=>photos.includes(baseName(x))))
  assert(!JSON.stringify(dishes).includes('IMPORTANT'))
  const find=(term,filters={})=>findDishes(dishes,{term,sort:0,...filters})
  for(const word of ['dosa','biryani','paneer','thali','chicken biryani']){
    assert(find(word).every(x=>x.name.toLowerCase().includes(word)))
  }
  assert.deepEqual(find('पनीर'),find('paneer'))
  assert.deepEqual(find('डोसा'),find('dosa'))
  const fast=find('bhai kuch spicy veg ₹300 ke andar, no peanuts and soy in 30 minutes')
  assert(fast.every(x=>x.price<=300&&x.veg_type==='veg'&&x.spice_level>=4&&x.eta_minutes<=30&&!x.allergens.some(a=>a==='peanut'||a==='soy')))
  if(city==='Bengaluru')assert(fast.length>0)
  const f=find('',{fast:true,top:true,cheap:true,sort:3})
  assert(f.every((x,i)=>x.price<=250&&x.rating>=4.5&&x.eta_minutes<=30&&(!i||x.price>=f[i-1].price)))
}
assert.deepEqual(parse('no peanuts and soy').avoid,['peanut','soy'])
const put=(items,expected={},code=200)=>api('/api/bag',{items,expected},code,'PUT')
const one={D0001:1},two={D0001:2}
await put(one)
await put(two,{},409)
await put({D0001:1,D0026:1},one,400)
const mixed={D0001:1,D0151:1,D0451:1}
const combined=await put(mixed,one)
assert.equal(combined.total,777)
assert.equal(new Set(combined.items.map(x=>x.restaurant_id)).size,3)
await put({...mixed,D0505:1},mixed,400)
assert.equal((await api('/api/me')).cart.total,777)
await put(one,mixed)
assert.equal((await api('/api/me')).cart.total,343)
const preview=await api('/api/commerce/preview_order',{})
await put(two,one)
await api('/api/commerce/place_order',{confirmation_id:preview.confirmation_id},400)
await put({},two)
await api('/api/profile',{diet:'veg',allergens:['peanut'],budget:500},200,'PUT')
for(const items of [two,{D0010:1},{D0002:1},{D0001:0},{D0301:1},{unknown:1}])await put(items,{},400)
const first=await api('/api/me')
assert(!first.cart.total)
await put(one)
const review=await api('/api/commerce/preview_order',{})
const order=await api('/api/commerce/place_order',{confirmation_id:review.confirmation_id})
assert.equal(order.total,343)
assert.equal((await api('/api/commerce/cancel_order',{order_id:order.order_id})).status,'CANCELLED')
console.log('Storefront tests passed across six cities, image coverage, local-language search, filters, cart rollback and checkout')

key=(await api('/api/eval/token',{city:'Bengaluru',diet:'nonveg',budget:900})).token
for(const dish_id of Object.keys(mixed))await api('/api/commerce/add_to_cart',{dish_id})
const multi=await api('/api/commerce/preview_order',{})
const body={confirmation_id:multi.confirmation_id,method:'demo_upi'}
const receipt=await api('/api/checkout/demo',body)
assert.equal(receipt.total,777)
assert.equal(new Set(receipt.items.map(x=>x.restaurant_id)).size,3)
await api('/api/checkout/demo',body,409)
assert.equal((await api('/api/me')).orders.length,1)
console.log('PASS: three kitchens, one combined demo checkout and no duplicate order')
