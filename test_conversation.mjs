import assert from 'node:assert/strict'
import {Genie} from './web/agent.mjs'
const base=process.env.BASE||'http://127.0.0.1:8011'
const p={city:'Bengaluru',budget:500,allergens:['peanut'],diet:'veg'}
const token=(await (await fetch(base+'/api/eval/token',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(p)})).json()).token
const tools=[]
const g=new Genie(token,base,n=>tools.push(n))
let r=await g.turn('Kaise ho bhai?',p)
assert.equal(r.kind,'chat'); assert.match(r.text,/badhiya|kaise|mood/i);assert.equal(tools.length,0)
r=await g.turn('fuck you',p)
assert.equal(r.kind,'chat');assert.match(r.text,/sorry|frustrat/i);assert.equal(tools.length,0)
r=await g.turn('mujhe paneer nahi chahiye',p);assert.equal(r.kind,'chat');assert.equal(tools.length,0)
r=await g.turn('litti chokha khana haiu',p)
assert.equal(r.regional.dish,'litti chokha');assert.match(r.text,/Bengaluru/);assert.equal((await g.call('view_cart')).total,0)
r=await g.turn('लिट्टी चोखा खाना है',p);assert.equal(r.regional.dish,'litti chokha');assert.match(r.text,/कार्ट नहीं बदला/)
r=await g.turn('Mujhe paneer chahiye 300 ke andar',p)
assert(r.dishes?.length,r.text);assert(r.dishes.every(x=>x.name.toLowerCase().includes('paneer')&&x.price<=300&&!x.allergens.includes('peanut')))
r=await g.turn('aur dikhao',p);assert(r.dishes?.length||r.kind==='clarify'); if(r.dishes)assert(r.dishes.every(x=>x.name.toLowerCase().includes('paneer')&&x.price<=300&&!x.allergens.includes('peanut')))
assert.equal((await g.call('view_cart')).total,0)
r=await g.turn('litti chokha kya hota hai?',p);assert.equal(r.kind,'chat');assert.match(r.text,/sattu/)
r=await g.turn('haan',p);assert(r.regional?.dish==='litti chokha')
assert.equal((await g.call('view_cart')).total,0)
r=await g.turn('show masala dosa under 300',p);assert(r.dishes?.length,r.text)
const dish=r.dishes[0].id
r=await g.turn('pehla wala',p);assert(r.preview);assert.equal(r.preview.items[0].id,dish)
const before=(await g.call('view_cart')).total
r=await g.turn('litti chokha khana haiu',p);assert.equal(r.regional.dish,'litti chokha')
assert.equal((await g.call('view_cart')).total,before)
assert.equal((await g.turn('yes',p)).kind,'clarify')
g.interpret=async()=>({mode:'llm',provider:'mock',reply:'I can help you explore new flavours.'})
const previous=await g.call('view_cart')
r=await g.turn('Can we talk about something else?',p)
assert.equal(r.kind,'chat');assert.equal(g.mode,'llm');assert.equal((await g.call('view_cart')).total,previous.total)
assert.equal((await (await fetch(base+'/api/me',{headers:{Authorization:'Bearer '+token}})).json()).orders.length,0)
console.log('PASS: natural chat, frustration, regional named dish, Hindi/Hinglish, multi-turn options, cart preservation, invalidated approval, model chat boundary')

// Reproduce the Delhi conversation with an existing bag and no model credentials.
{
 const profile={city:'Delhi',budget:500,diet:'veg',allergens:[]}
 const {token}=await (await fetch(base+'/api/eval/token',{method:'POST',
   headers:{'Content-Type':'application/json'},body:JSON.stringify(profile)})).json()
 const calls=[]
 const chat=new Genie(token,base,name=>calls.push(name))
 const before=await chat.call('add_to_cart',{dish_id:'D0505',quantity:2})
 assert.equal(before.total,184)
 calls.length=0
 for(const message of ['hello','aur bhai kaise ho','kaise ho bhai?','main bhi theek hu']){
   const reply=await chat.turn(message,profile)
   assert.equal(reply.kind,'chat',message)
   if(message.includes('kaise'))assert.match(reply.text,/badhiya/)
 }
 assert.deepEqual(calls,[])
 const options=await chat.turn('kuch sasta aur achha khane ke liye hame batao',profile)
 assert(options.dishes?.length>=2,options.text)
 const first=options.dishes[0]
 assert.match(options.text,/₹316/)
 assert(options.text.includes(first.name))
 assert.equal(first.price,92)
 assert(options.dishes.every((d,i,a)=>d.price<=316&&d.veg_type==='veg'&&
   d.restaurant_id==='R021'&&(!i||d.price>=a[i-1].price)))
 assert.deepEqual(calls,['view_cart','search_restaurants'])
 assert.equal((await chat.turn('aur sasta',profile)).kind,'clarify')
 assert.deepEqual(await chat.call('view_cart'),before)
 const preview=await chat.turn('pehla wala',profile)
 assert(preview.preview.items.some(d=>d.id===first.id))
 assert.equal(preview.preview.total,184+first.price)
 assert(!calls.includes('place_order'))
}
{
 const {token}=await (await fetch(base+'/api/eval/token',{method:'POST',
   headers:{'Content-Type':'application/json'},body:JSON.stringify(p)})).json()
 const chat=new Genie(token,base)
 for(const message of ['bhai kuch sasta dikhao 150 ke andar','kuch achha khane ko batao','show affordable food']){
   const r=await chat.turn(message,p)
   assert(r.dishes?.length,r.text)
   assert(r.dishes.every(d=>d.price<=150&&!d.allergens.includes('peanut')&&d.veg_type==='veg'))
 }
 assert.equal((await chat.call('view_cart')).total,0)
}
console.log('PASS: Hinglish greetings, affordable meals, remaining budget, cart preservation and follow-up selection')
