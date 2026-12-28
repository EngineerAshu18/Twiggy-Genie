const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm')
const source=fs.readFileSync('web/india.html','utf8').split('<script>')[1].split('</script>')[0]
const fixture=fs.readFileSync('atlas-test.cjs','utf8').split('eval(require')[0]
const cache=new Map([['twiggy.discovery.visit','123']])
const store={getItem:k=>cache.get(k),setItem:(k,v)=>cache.set(k,v)}
function visit(action=''){
 const ctx={storage:store,require,URLSearchParams};ctx.global=ctx
 return vm.runInNewContext(fixture+'\nwindow.localStorage=localStorage=storage;\n'+source+'\n'+action+
 '\nrefresh();assert.equal(matches.length,478);assert.equal(feature,rows[0]);feature[1]',ctx)
}
let last=''
for(let i=0;i<30;i++){const next=visit();assert.notEqual(next,last);last=next}
visit("for(let i=0;i<5;i++)show(unique.find(a=>a[1]==='Lucknowi biryani'))")
for(let i=0;i<10;i++)assert.match(visit(),/biryani|pulao|tehri|tahiri/i)
visit("taste={views:{},skip:[],chosen:['Dosa']};persistTaste()")
assert.match(visit(),/dosa|idli|uttapam|appam|vada/i)
const skipped=visit()
visit("$('skipSpot').onclick();assert(!taste.skip.includes(feature[1]))")
const shop=fs.readFileSync('web/shop.mjs','utf8')
const rank=vm.runInNewContext(shop.slice(shop.indexOf('function ranking('),shop.indexOf('function freshMenu('))+';ranking')
const list=['A','B','C'].map(id=>({id,cuisine:id,rating:4,eta_minutes:20}))
const result=rank(list,[{status:'DELIVERED',items:[list[1],{id:'missing'}]},{status:'CANCELLED',items:[list[2]]}],{A:3},new Set())
assert.equal(result.ranked[0].id,'B')
assert.equal(result.ranked[1].id,'A')
assert(!result.bought.has('C'))
assert(!result.ranked.some(x=>x.id==='missing'))
console.log('Cold start, repeat views, taste controls, skipped dishes and order rankings passed')
