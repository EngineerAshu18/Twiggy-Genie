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
