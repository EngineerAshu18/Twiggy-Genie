import assert from 'node:assert/strict'
import {Genie} from './web/agent.mjs'
import {findCity,normalize,requestFilters} from './web/conversation.mjs'
const base=process.env.BASE||'http://127.0.0.1:8011'
const profile={city:'Bengaluru',budget:500,allergens:['peanut'],diet:'veg'}
const mock=proposal=>({mode:'llm',provider:'mock Gemini',proposal:{query:'',cuisine:'',max_price:100000,max_eta_minutes:999,min_spice:1,max_spice:5,exclude_allergens:[],...proposal}})
async function session(){
 const {token}=await (await fetch(base+'/api/eval/token',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(profile)})).json()
 const calls=[]
 const g=new Genie(token,base,n=>calls.push(n))
 return {g,calls,me:async()=>await (await fetch(base+'/api/me',{headers:{Authorization:'Bearer '+token}})).json()}
}
assert.equal(requestFilters('200 rupaye ke andar').budget,200)
assert.equal(requestFilters('बिना प्याज़ लहसुन').noOnionGarlic,true)
assert.equal(requestFilters('without onions and garlic').noOnionGarlic,true)
assert.equal(findCity('लखनऊ में 200 रुपये के अंदर खाना',['Lucknow']).city,'Lucknow')
assert.deepEqual(findCity('Lucknow mein 200 rupaye ke andar kuch veg suggest karo.',['Lucknow','Bengaluru']),{city:'Lucknow',text:'200 rupaye ke andar kuch veg suggest karo.'})
assert.deepEqual(findCity('Bengaluru mein kuch aur suggest karo',['Lucknow','Bengaluru']),{city:'Bengaluru',text:'kuch aur suggest karo'})
for(const [input,city] of [['Change city Mumbai','Mumbai'],['Change city to Mumbai','Mumbai'],['Switch to Mumbai','Mumbai'],['Ab Delhi dikhao','Delhi'],['Mumbai ka khana dikhao','Mumbai'],['Location change karo Pune','Pune']]){
 assert.deepEqual(findCity(input,['Mumbai','Delhi','Pune']),{city,text:'Suggest a meal'})
}
assert.deepEqual(findCity('Change city Mumbai dosa under ₹200',['Mumbai']),{city:'Mumbai',text:'dosa under ₹200'})
assert.equal(findCity('I want Mumbai-style pav bhaji',['Mumbai']),null)

{
 const {g,calls,me}=await session()
 g.setDiscoveryCity('Lucknow')
 g.interpret=async()=>{throw Error('Do not ask model to invent local prices')}
 for(const text of ['200 rupaye ke andar kuch veg suggest karo','Bina pyaz lahsun ke kuch batao','Kuch aur suggest karo, budget wahi rahega','Isko order karna hai','haan']){
   const r=await g.turn(text,profile)
   assert.equal(r.regional.city,'Lucknow',r.text)
   assert.match(r.text,/₹200/)
   assert(!r.preview&&!r.order)
 }
 assert.equal(g.constraints.diet,'jain')
 assert.equal(calls.length,0)
 assert.equal((await me()).profile.city,'Bengaluru')
 assert.equal((await me()).cart.total,0)
 g.resetContext({keepLimits:true})
 assert.equal(g.discoveryCity,null)
 assert.equal(g.constraints.cap,200)
 assert.equal(g.constraints.diet,'jain')
}
{
 const {g}=await session()
 g.interpret=async()=>mock({query:'jain',max_price:500,diet:'jain'})
 let r=await g.turn('Bina pyaz lahsun ke kuch batao, 200 rupaye ke andar',profile)
 assert.equal(g.constraints.cap,200)
 assert.equal(g.lastOptions.query,'')
 assert.equal(g.constraints.diet,'jain')
 assert(r.dishes?.length,r.text)
 assert(r.dishes.every(d=>d.price<=200&&d.jain_friendly&&d.veg_type==='veg'&&!d.allergens.includes('peanut')))
 // Force an empty result, then a misleading broad LLM interpretation.
 g.interpret=async()=>mock({query:'litti chokha',max_price:500})
 r=await g.turn('Litti chokha chahiye',profile)
 assert(!r.dishes?.length)
 assert.equal(g.constraints.cap,200)
 g.interpret=async()=>mock({query:'paneer',max_price:500})
 r=await g.turn('Kuch aur suggest karo, budget wahi rahega',profile)
 assert.equal(g.constraints.cap,200)
 assert.equal(g.constraints.diet,'jain')
 assert(r.dishes?.length,r.text)
 assert(r.dishes.every(d=>d.price<=200&&d.jain_friendly&&!d.allergens.includes('peanut')))
}
{
 const {g,me}=await session()
 g.interpret=async()=>mock({query:'dosa',max_price:500})
 let r=await g.turn('Show dosa under ₹300',profile)
 assert(r.dishes?.length>1,r.text)
 const id=r.dishes[1].id
 // Ordering references go to deterministic commerce, not a conversational refusal.
 g.interpret=async()=>({mode:'llm',provider:'mock Gemini',reply:'I cannot order.'})
 r=await g.turn('Isko order karna hai',profile)
 assert.equal(r.kind,'clarify')
 assert(r.dishes.length>1)
 assert.equal((await me()).cart.total,0)
 r=await g.turn('second one',profile)
 assert(r.preview,r.text)
 assert.equal(r.preview.items[0].id,id)
 assert.equal((await me()).orders.length,0)
 await g.turn('no',profile)
 assert.equal((await g.turn('yes',profile)).kind,'clarify')
 assert.equal((await me()).orders.length,0)
}
{
 const {g,me}=await session()
 let r=await g.turn('Show dosa under ₹300',profile)
 assert(r.dishes?.length)
 // A new dietary restriction must not be sent as a stale "show more" call.
 r=await g.turn('Show more under ₹100',profile)
 assert.equal(g.constraints.cap,100)
 if(r.dishes)assert(r.dishes.every(d=>d.price<=100))
 assert.equal((await me()).cart.total,0)
 g.resetContext()
 assert.equal(g.constraints,null)
}
console.log('PASS: city memory, ₹200 budget, Jain-labelled preference, empty results, model narrowing, ambiguous selection, preview and explicit confirmation, new chat reset')

{
 const {g,me}=await session()
 g.interpret=async()=>mock({query:'spicy',min_spice:4})
 const r=await g.turn(
   'Suggest spicy vegetarian food under ₹250. No peanuts.',
   profile
 )
 assert.equal(g.lastOptions.query,'')
 assert(g.lastOptions.min_spice>=4)
 assert.equal((await me()).cart.total,0)
 console.log('PASS: spicy preference is not a dish keyword')
}

{
 const {g,me}=await session()
 let r=await g.turn('Suggest paneer dishes under ₹250',profile)
 assert(r.dishes?.length,r.text)
 const id=r.dishes[0].id
 r=await g.turn('Add the first one to my bag',profile)
 assert(r.preview,r.text)
 assert.equal(r.preview.items[0].id,id)
 assert.equal((await me()).orders.length,0)
 console.log('PASS: exact recommendation added to bag')
}

{
 const {g,me}=await session()
 let r=await g.turn('Suggest paneer dishes under ₹250',profile)
 assert(r.dishes?.length,r.text)
 const cheapest=Math.min(...r.dishes.map(d=>d.price))
 r=await g.turn('Show me cheaper options',profile)
 assert.equal(g.lastOptions.query,'paneer')
 if(r.dishes?.length){
   assert(r.dishes.every(d=>
     d.name.toLowerCase().includes('paneer') &&
     d.price<cheapest
   ))
 }
 assert.equal((await me()).cart.total,0)
 console.log('PASS: cheaper options preserve dish context')
}

{
 const {g,me}=await session()
 const r=await g.turn('Add the first one to my bag',profile)
 assert.equal(r.kind,'clarify')
 assert.equal((await me()).cart.total,0)
 console.log('PASS: missing recommendation cannot add random item')
}
