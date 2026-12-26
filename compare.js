const menuSnapshot=MENU_DATA
let requestNo=0
function setupCompare(){
 const fields=[
 ['budgetTitle',T('Compare meals','खाने की तुलना','খাবার তুলনা','जेवणाची तुलना')],
 ['cityTitle',T('Demo city','डेमो शहर','শহর','शहर')],
 ['amtTitle',T('Total ₹','कुल ₹','মোট ₹','एकूण ₹')],
 ['numTitle',T('People','लोग','জন','लोक')],
 ['vegTitle',T('Veg only','शाकाहारी','নিরামিষ','शाकाहारी')],
 ['rankTitle',T('Sort by','क्रम','সাজান','क्रम')],
 ['cheap',T('Lowest cost','कम कीमत','কম দাম','कमी किंमत')],
 ['fast',T('Fastest','जल्दी','দ্রুত','लवकर')],
 ['best',T('Top rated','रेटिंग','রেটিং','रेटिंग')],
 ['rules',T('Demo menu · One item per person · City-centre ETA · Fees excluded','डेमो मेन्यू · प्रति व्यक्ति एक आइटम · समय शहर के केंद्र से · शुल्क अलग','ডেমো · জনপিছু এক আইটেম · শহর কেন্দ্র থেকে সময় · ফি বাদ','डेमो · प्रत्येकी एक पदार्थ · शहर मध्यापासून वेळ · शुल्क वेगळे')]
 ]
 fields.forEach(([id,value])=>$(id).textContent=value)
 $('dishQuery').placeholder=q.placeholder.split(',')[0]
 $('budgetPanel').ontoggle=()=>{if($('budgetPanel').open)compareMeals()}
 if($('budgetPanel').open)compareMeals()
}
for(const c of new Set(menuSnapshot.map(x=>x.city)))$('demoCity').add(new Option(c,c))
$('demoCity').value='Delhi'
function offlineCompare(p){
 const items=menuSnapshot.filter(x=>x.city===p.city&&x.price*p.people<=p.budget&&(!p.veg||x.veg)&&x.name.toLowerCase().includes(p.q.toLowerCase()))
 const score=x=>p.sort==='rating'?-x.rating:x[p.sort]
 return items.sort((a,b)=>score(a)-score(b)||a.price-b.price||a.eta-b.eta).slice(0,6).map(x=>({...x,total:x.price*p.people}))
}
async function compareMeals(){
 const seq=++requestNo,box=$('choices'),status=$('choiceStatus')
 const p={city:$('demoCity').value,people:Number($('heads').value),budget:Number($('amount').value),sort:$('rank').value,veg:!!$('onlyVeg').checked,q:$('dishQuery').value.trim()}
 box.replaceChildren()
 if(!Number.isInteger(p.people)||!Number.isInteger(p.budget)||p.people<1||p.people>12||p.budget<1||p.budget>50000){status.textContent='₹1 – ₹50,000  ·  1 – 12 '+$('numTitle').textContent;return}
 status.textContent='…'
 let list,snapshot=false
 try{
 if(!window.location?.protocol.startsWith('http'))throw Error()
 const res=await fetch('/india/compare?'+new URLSearchParams(p),{signal:AbortSignal.timeout(3500)})
 if(!res.ok)throw Error()
 list=(await res.json()).items
 if(!Array.isArray(list))throw Error()
 }catch{list=offlineCompare(p);snapshot=true}
 if(seq!==requestNo)return
 status.textContent=(snapshot?T('Offline menu','ऑफ़लाइन मेन्यू','অফলাইন মেনু','ऑफलाइन मेनू')+' · ':'')+(list.length?T('Budget per person','प्रति व्यक्ति बजट','জনপিছু বাজেট','प्रत्येकी बजेट')+' ₹'+Math.floor(p.budget/p.people):T('No match. Try a higher budget or another dish.','बजट बढ़ाएँ या दूसरी डिश चुनें।','বাজেট বাড়ান বা অন্য পদ বাছুন।','बजेट वाढवा किंवा दुसरा पदार्थ निवडा.'))
 for(const x of list){
 const tile=add(box,'article','')
 add(tile,'small',x.restaurant+' · ★ '+x.rating)
 add(tile,'b',x.name)
 add(tile,'span','₹'+x.price+' × '+p.people+' · '+x.eta+T(' min',' मिनट',' মিনিট',' मिनिटे'))
 add(tile,'strong','₹'+x.total)
 }
}
let pause
$('compareFields').oninput=()=>{requestNo++;clearTimeout(pause);pause=setTimeout(compareMeals,180)}
setupCompare()
