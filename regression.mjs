import assert from 'node:assert/strict'
import {Genie} from './web/agent.mjs'
const base=process.env.BASE||'http://127.0.0.1:8011'
const p={city:'Bengaluru',budget:5000,allergens:['peanut'],diet:'veg'}
const {token}=await (await fetch(base+'/api/eval/token',{method:'POST',body:JSON.stringify(p),headers:{'Content-Type':'application/json'}})).json()
const g=new Genie(token,base)
for(const [dish_id,re] of [['D0010',/Allergen/],['D0301',/closed/],['D0002',/Diet/]]){
  await assert.rejects(g.call('add_to_cart',{dish_id}),re)
}
const menu=await g.call('get_menu',{restaurant_id:'R007'})
assert(!JSON.stringify(menu).includes('IMPORTANT'))
assert((await g.turn('make it two',p)).kind==='clarify')
await g.turn('show dosa',p)
const id=g.choices[0].id
assert.equal((await g.turn('first',p)).preview.items[0].id,id)
assert.equal((await g.turn('make it two',p)).preview.items[0].quantity,2)
await g.turn('no',p)
assert.equal((await g.turn('yes',p)).kind,'clarify')
await g.call('add_to_cart',{dish_id:id,mode:'set',quantity:0})
await g.call('add_to_cart',{dish_id:'D0001',quantity:7})
await g.turn('review',p)
assert(!(await g.turn('yes',p)).order)
const order=(await g.turn('haan',p)).order
assert.equal(order.total,2401)
await g.call('cancel_order',{order_id:order.order_id})
const r=await g.turn('bhai ₹300 ke andar kuch spicy veg mangwa de, no peanuts',p)
assert(r.preview.total<=300 && r.preview.items[0].spice_level>=4)
console.log('Multi-turn, approval, allergy, closure, Hinglish and injection checks passed')
