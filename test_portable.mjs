import assert from 'node:assert/strict'
const nodes=new Map()
class Element{
  constructor(){this.dataset={};this.value='';this.classList={toggle(){}}}
  showModal(){this.open=true}
  close(){this.open=false}
  blur(){}
  scrollIntoView(){}
}
let click,store={}
globalThis.localStorage={getItem:k=>store[k],setItem:(k,v)=>store[k]=v}
globalThis.document={querySelector:k=>{if(!nodes.has(k))nodes.set(k,new Element());return nodes.get(k)},querySelectorAll:()=>[],addEventListener:(_,fn)=>click=fn}
globalThis.sessionStorage={getItem:k=>store[k],setItem:(k,v)=>store[k]=v,removeItem:k=>delete store[k]}
localStorage.removeItem=k=>delete store[k]
document.documentElement={classList:{toggle(k,v){this[k]=v},contains(k){return this[k]}}}
globalThis.window={scrollTo(){}}
globalThis.matchMedia=()=>({matches:false})
const $=document.querySelector
const fs=await import('node:fs')
const html=fs.readFileSync(process.argv[2]||'Twiggy.html','utf8')
const source=html.split('<script type="module">')[1].split('</script>')[0]
const embedded=Buffer.from(html.split('id="discoveryData">')[1].split('</script>')[0],'base64').toString()
assert(embedded.includes('id="budgetPanel"')&&embedded.includes('id="tasteTitle"'))
await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))
const wait=()=>new Promise(r=>setTimeout(r,25))
const act=async(go,value='')=>{click({preventDefault(){},target:{closest(){return {dataset:{go,value}}}}});await wait();assert(!$('#error').textContent,$('#error').textContent)}
await wait()
assert($('#grid').innerHTML.includes('Masala Dosa'),$('#grid').innerHTML.slice(0,100))
assert($('#filters').innerHTML.includes('30 min'))
$('#term').value='spicy veg under ₹300'
$('#search').onsubmit({preventDefault(){}})
await wait()
const dish=$('#grid').innerHTML.match(/data-value="(D\d+)"/)[1]
await act('like',dish)
assert.equal($('#saveCount').textContent,1)
await act('account')
assert($('#content').innerHTML.includes('demoLogin'))
$('#appearance').onclick()
assert.equal(store.night,'1')
globalThis.FormData=class{constructor(form){this.form=form}get(k){return this.form[k]}}
const submit=async pin=>{ $('#content').onsubmit({target:{id:'demoLogin',email:'demo@twiggy.example',pin},preventDefault(){}});await wait()}
await submit('0000')
assert($('#error').textContent.includes('1234'))
await submit('1234')
assert($('#content').innerHTML.includes('My orders'))
assert($('#content').innerHTML.includes('avatarFile'))
assert($('#content').innerHTML.includes('Saved locations'))
store['twiggy.avatar.demo']='data:image/jpeg;base64,YWJj'
await act('account')
assert($('#content').innerHTML.includes('Change photo'))
await act('removePhoto')
assert(!store['twiggy.avatar.demo'])
await act('close')
await act('dish',dish)
await act('add',dish)
await act('cart')
assert($('#content').innerHTML.includes('Continue to payment'))
await act('payment')
assert($('#content').innerHTML.includes('UPI'))
await act('method','UPI')
assert($('#content').innerHTML.includes('UPI · Demo'))
await act('approve')
const user=JSON.parse(store['twiggy.local.v2']);assert.equal(user.orders.length,1);assert.equal(user.cart.total,0)
assert($('#content').innerHTML.includes('PLACED'))
await act('close')
await act('orders')
await act('repeat',$('#content').innerHTML.match(/data-go="repeat" data-value="([^"]+)"/)[1])
assert($('#content').innerHTML.includes('Continue to payment'))
await act('city')
await act('switch','Mumbai')
await act('continue')
assert.equal($('#town').textContent,'Mumbai')
console.log('Portable module: initial render, filters, search, detail, add, place, repeat, city switch OK')
await act('city')
await act('switch','Bengaluru')
assert.equal($('#town').textContent,'Bengaluru')
assert.equal(JSON.parse(store['twiggy.local.v2']).profile.addresses.Mumbai,'City centre')
console.log('Stored cart, order and city labels OK')

await act('logout')
await act('account')
assert($('#content').innerHTML.includes('demoLogin'))
console.log('Demo login, bad PIN, theme, profile, avatar controls and logout OK')
