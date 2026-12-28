import assert from 'node:assert/strict'
import {Genie} from './web/agent.mjs'
const base=process.env.BASE||'http://127.0.0.1:8011'
async function sample(budget){const profile={diet:'veg',allergens:['peanut'],city:'Bengaluru',budget};const token=(await (await fetch(base+'/api/eval/token',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(profile)})).json()).token;return {profile,g:new Genie(token,base)}}
{
 const {g,profile}=await sample(1000)
 const r=await g.turn('2 masala dosa and a medu vada',profile)
 assert(r.preview,r.text);assert.equal(r.preview.items.reduce((n,x)=>n+x.quantity,0),3);assert.equal(r.preview.items.length,2)
 assert(r.preview.total<=1000);assert.equal(new Set(r.preview.items.map(x=>x.restaurant_id)).size,1)
 const no=await g.turn('No',profile);assert.match(no.text,/Nothing ordered/)
}
{
 const {g,profile}=await sample(500)
 const r=await g.turn('2 masala dosa and a medu vada',profile)
 assert(!r.preview);assert.equal((await g.call('view_cart')).total,0)
}
{
 const {g,profile}=await sample(500)
 g.interpret=async()=>({mode:'llm',provider:'mock',proposal:{query:'dosa',cuisine:'',max_price:500,max_eta_minutes:999,min_spice:1,max_spice:5,exclude_allergens:[]}})
 const r=await g.turn('Show something under ₹300',profile)
 assert.equal(g.mode,'llm');assert(r.dishes?.length);assert(r.dishes.every(x=>x.price<=300&&x.veg_type==='veg'&&!x.allergens.includes('peanut')))
 assert.equal((await g.call('view_cart')).total,0)
}
console.log('PASS: multi-item atomic cart, no match rollback, LLM interpretation cannot raise explicit cap')
