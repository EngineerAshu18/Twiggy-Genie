const read=k=>{try{return localStorage[k]}catch{}},write=(k,v)=>{try{localStorage[k]=v}catch{}}
const langs=['en','hi','bn','mr']
let lang=langs.includes(read('language'))?read('language'):'en'
const T=(...a)=>a[langs.indexOf(lang)]
const controls={
search:['Search','खोजें','খুঁজুন','शोधा'],food:['Dishes','व्यंजन','খাবার','पदार्थ'],shops:['Restaurants','रेस्टोरेंट','রেস্তোরাঁ','रेस्टॉरंट'],random:['Surprise me','कुछ नया','নতুন কিছু','काहीतरी नवीन'],reset:['Reset','हटाएँ','মুছুন','हटवा'],more:['Show more','और देखें','আরও দেখুন','आणखी पाहा'],locate:['◎ Near me','◎ मेरे पास','◎ কাছাকাছি','◎ जवळपास'],heading:['Explore by region','प्रदेश के स्वाद','অঞ্চলের স্বাদ','प्रदेशानुसार शोधा']}
function theme(dark){
 document.documentElement.classList.toggle('night',dark)
 $('theme').textContent=dark?T('☀ Light','☀ उजाला','☀ আলো','☀ प्रकाश'):T('☾ Dark','☾ डार्क','☾ অন্ধকার','☾ गडद')
 $('theme').onclick=()=>{write('night',dark?'0':'1');write('genie.theme',dark?'light':'dark');theme(!dark);window.parent?.twiggyShop?.setTheme(!dark)}
}
function localize(){
 document.documentElement.lang=lang
 $('lang').value=lang
 const mode=read('genie.theme');theme(mode==='dark'||(mode==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches)||(!mode&&read('night')==='1'))
 for(let id in controls)$(id).textContent=T(...controls[id])
 $('headline').innerHTML=T('Local bites.<br><em>Big flavours.</em>','हर शहर का<br><em>अपना स्वाद।</em>','প্রতি শহরের<br><em>নিজস্ব স্বাদ।</em>','प्रत्येक शहराची<br><em>वेगळी चव.</em>')
 $('sub').textContent=T('Discover the dishes India loves, one city at a time.','अपनी अगली पसंद भारत की गलियों में खोजें।','ঘুরে দেখুন ভারতের রান্নাঘর।','भारताच्या विविध चवी शोधा.')
 q.placeholder=T('Dish, restaurant or city','व्यंजन, रेस्टोरेंट या शहर','খাবার, রেস্তোরাঁ বা শহর','पदार्थ, रेस्तराँ किंवा शहर')
 city.placeholder=T('City or PIN','शहर या पिन','শহর বা পিন','शहर किंवा पिन')
 $('all').textContent=T('All states & UTs','सभी प्रदेश','সব অঞ্চল','सर्व प्रदेश')
 $('mic').title=T('Voice search','बोलकर खोजें','কথা বলে খুঁজুন','बोलून शोधा')
 $('mic').setAttribute('aria-label',$('mic').title)
 $('footSearch').textContent=T('Search','खोजें','খুঁজুন','शोधा')
 $('footSaved').textContent='♡ '+T('Saved','पसंद','পছন্দ','आवडी')
 $('footTop').textContent=T('Back to top','ऊपर जाएँ','উপরে যান','वर जा')+' ↑'
 $('footHint').textContent=T('Images are illustrative. Check availability with the restaurant.','तस्वीरें उदाहरण हैं। उपलब्धता रेस्टोरेंट से पूछें।','ছবি উদাহরণমাত্র। রেস্তোরাঁয় প্রাপ্যতা জেনে নিন।','चित्रे उदाहरणासाठी आहेत. उपलब्धता रेस्टॉरंटमध्ये तपासा.')
 $('notice').textContent=''
}
$('lang').onchange=()=>{lang=$('lang').value;write('language',lang);localize();tasteControls();setupCompare();refresh()}
const say=x=>$('notice').textContent=x
$('mic').onclick=()=>{
 const Speech=window.SpeechRecognition||window.webkitSpeechRecognition
 const fail=()=>say(T('Voice unavailable. Check microphone access or type.','माइक अनुमति जाँचें या टाइप करें।','মাইক পরীক্ষা করুন বা লিখুন।','माइक तपासा किंवा टाइप करा.'))
 if(!Speech)return fail()
 try{
 const rec=new Speech();rec.lang=lang+'-IN'
 rec.onresult=e=>{q.value=e.results[0][0].transcript;region.value=city.value='';only=false;say('');searchNow()}
 rec.onerror=fail
 rec.onend=()=>{$('mic').disabled=false;if($('notice').textContent.endsWith('…'))fail()}
 rec.start();$('mic').disabled=true;say(T('Listening…','सुन रहा हूँ…','শুনছি…','ऐकत आहे…'))
 }catch{fail()}
}
const points=COORDS
$('locate').onclick=()=>{
 const fail=()=>say(T('Choose your city manually below.','नीचे अपना शहर चुनें।','নিচে শহর বাছুন।','खाली शहर निवडा.'))
 if(!window.navigator.geolocation)return fail()
 say(T('Locating…','स्थान खोज रहे हैं…','খুঁজছি…','शोधत आहे…'))
 window.navigator.geolocation.getCurrentPosition(({coords:c})=>{
 let best=35,found
 for(let [town,state,y,x] of points){
 const km=111*Math.hypot(c.latitude-y,(c.longitude-x)*Math.cos(y*Math.PI/180))
 if(km<best){found=[town,state];best=km}
 }
 if(!found)return fail()
 ;[city.value,region.value]=found;q.value='';mode=0;only=false;refresh()
 say(T('Closest listed city','नज़दीकी शहर','কাছের শহর','जवळचे शहर')+' · '+found[0])
 },fail,{timeout:10000})
}
function picks(saved){
 const box=$('picks');box.replaceChildren()
 const states=new Set(saved.map(a=>a[2]))
 const items=rows.filter(a=>!a[0]&&!taste.skip.includes(a[1])&&(likes.has(key(a))||taste.views[a[1]]||tags(a[1]).some(g=>taste.chosen.includes(g))||states.has(a[2])||recent.some(t=>norm([a[1],a[2],...a[3]].join(' ')).includes(norm(t))))).slice(0,5)
 box.hidden=!items.length||only
 if(box.hidden)return
 add(box,'b',T('For you','आपके लिए','আপনার জন্য','तुमच्यासाठी'))
 for(const a of items){const b=add(box,'button',a[1]);photo(add(b,'i',''),a[1]);b.onclick=()=>{city.value='';show(a)}}
}
localize()

$('footTop').onclick=()=>{window.scrollTo({top:0,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})}
$('footSearch').onclick=()=>{q.focus();q.select();q.scrollIntoView({block:'center'})}
$('footSaved').onclick=()=>{only=false;$('saved').onclick()}
