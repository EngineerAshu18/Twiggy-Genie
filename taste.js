// Only known dish names enter the view counter. Saved entries are separate.
const groups={
 'Biryani':/biryani|pulao|tehri|tahiri/i,
 'Dosa':/dosa|idli|uttapam|appam|vada\b/i,
 'Chaat':/chaat|puchka|tikki|bhel|kachori|pani puri|ghugni/i,
 'Paneer':/paneer|chhena/i,
 'Momos':/momo|thukpa|noodle|chowmein|dumpling/i,
 'Sweets':/kheer|jalebi|malpua|sandesh|rosogolla|halwa|ladd?oo|kulfi|barfi|peda|payasam|mishti|jamun|rabri/i,
 'Kebabs':/kebab|kabab|tandoori|tikka|seekh/i,
 'Paratha':/paratha|parotta|kulcha|roti|bhature/i
}
const tags=x=>Object.keys(groups).filter(g=>groups[g].test(x))
const tasteKey='twiggy.local.taste.1'
let taste={views:{},chosen:[],skip:[]}
try{
 const t=JSON.parse(localStorage.getItem(tasteKey))
 if(t&&Array.isArray(t.chosen)&&Array.isArray(t.skip)&&t.views&&typeof t.views==='object')taste=t
}catch{}
function persistTaste(){try{localStorage.setItem(tasteKey,JSON.stringify(taste))}catch{}}
function viewed(x){
 const now=Date.now(),old=taste.views[x]
 taste.views[x]=[Math.min(12,1+(Number(old?.[0])||0)),now]
 persistTaste()
}
const signature=row=>row.slice(0,5).join('|')
const bestOfIndia=unique.filter(a=>/^(masala dosa|litti chokha|momos|hyderabadi biryani|chole bhature|vada pav|pav bhaji|khaman dhokla|dal baati churma|kathi roll|lucknowi biryani|misal pav|aloo tikki chaat|kerala sadya|galouti kebab|kolkata biryani|malaiyo|sandesh|jalebi|appam and stew|bisi bele bath|butter chicken|sattu paratha|laal maas)$/i.test(a[1]))
let rows=[],feature
function rankTaste(){
 const weights=new Map(),areas=new Map(),points=new Map()
 for(const a of unique){
  const [,name,state]=a
  const [count,time]=Array.isArray(taste.views[name])?taste.views[name]:[0,0]
  const interest=(likes.has(signature(a))?14:0)+Math.min(12,count)*3*Math.pow(.5,Math.max(0,Date.now()-time)/2592000000)
  if(!interest||taste.skip.includes(name))continue
  points.set(name,interest)
  for(const g of tags(name))weights.set(g,(weights.get(g)||0)+interest)
  areas.set(state,(areas.get(state)||0)+interest)
 }
 const scored=cycle(unique,visit*37).map(a=>{
  const [,x,s]=a
  const search=recent.some(t=>norm(t).length>=3&&norm(x).includes(norm(t)))
  const affinity=Math.max(0,...tags(x).map(g=>(taste.chosen.includes(g)?24:0)+Math.min(20,(weights.get(g)||0)*.65)))
  const score=(points.get(x)||0)+affinity+(search?15:0)+Math.min(4,(areas.get(s)||0)*.25)
  return {a,score}
 }).filter(o=>!taste.skip.includes(o.a[1])).sort((a,b)=>b.score-a.score)
 const preferred=scored.filter(o=>o.score>=2&&o.score>=scored[0].score*.42).map(o=>o.a).slice(0,6)
 const curated=cycle(bestOfIndia,visit*5).filter(a=>!taste.skip.includes(a[1]))
 const pool=preferred.length?preferred.slice():curated
 if(pool.length===1){
  const similar=scored.find(o=>o.a!==pool[0]&&o.a[2]===pool[0][2])
  if(similar)pool.push(similar.a)
 }
 let last=''
 try{last=localStorage.getItem('twiggy.lastSpot')}catch{}
 feature=cycle(pool,visit).find(a=>a[1]!==last)||pool[0]||scored[0]?.a||unique[0]
 try{localStorage.setItem('twiggy.lastSpot',feature[1])}catch{}
 const front=[feature,...preferred,...scored.filter(o=>o.score>0).slice(0,8).map(o=>o.a),...curated.slice(0,8)]
 rows=[...new Set([...front,...scored.map(o=>o.a),...unique]),...extra,...cycle(catalogRows.filter(a=>a[0]),visit*17)]
 photo($('spotImage'),feature[1])
 $('spotName').textContent=feature[1]+' ↗'
 $('spot').onclick=()=>show(feature)
}
function tasteControls(){
 const box=$('tasteOptions');box.replaceChildren()
 $('tasteTitle').textContent=T('Choose your favourites','अपनी पसंद चुनें','পছন্দ বাছুন','आवड निवडा')
 for(const g of Object.keys(groups)){
  const b=add(box,'button',g)
  b.setAttribute('aria-pressed',taste.chosen.includes(g))
  b.onclick=()=>{
   taste.chosen=taste.chosen.includes(g)?taste.chosen.filter(x=>x!==g):[...taste.chosen,g]
   persistTaste();rankTaste();tasteControls();refresh()
  }
 }
 add(box,'button',T('Clear taste history','पसंद की हिस्ट्री हटाएँ','ইতিহাস মুছুন','इतिहास हटवा')).onclick=()=>{
  taste={views:{},chosen:[],skip:[]};recent=[];try{delete localStorage.twigRecent}catch{}
  persistTaste();rankTaste();tasteControls();refresh()
 }
 $('skipSpot').textContent=T('Show something else','कुछ और दिखाएँ','অন্য কিছু','दुसरे दाखवा')
 $('skipSpot').onclick=()=>{taste.skip=[...taste.skip,feature[1]].slice(-40);persistTaste();rankTaste();refresh()}
}
rankTaste()
