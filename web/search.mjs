// Same search and ranking for the hosted storefront and the portable preview.
export const photos=[["Veg Dum Biryani","Masala Dosa","Paneer Butter Masala","Veg Hakka Noodles","Pani Puri","Gulab Jamun","Veg Thali","Quinoa Salad","Pav Bhaji","Idli Sambar","Chilli Paneer","Dal Makhani","Veg Manchurian","Aloo Paratha","Chole Bhature","Chocolate Brownie"],["Paneer Tikka Salad","Rava Upma","Sprouts Chaat","Rasmalai","Lemon Rice","Dabeli","Medu Vada","Fruit Custard","Bhel Puri","Vada Pav","Millet Khichdi","Jeera Rice","Kadai Paneer","Peanut Chikki","Schezwan Fried Rice","Paneer Biryani"],["Hyderabadi Chicken Biryani","Butter Chicken","Chicken Kathi Roll","Egg Fried Rice","Fish Fry","Prawn Curry","Kung Pao Chicken","Rogan Josh","Mutton Biryani","Chettinad Chicken","Egg Biryani","Grilled Chicken Bowl","Crab Masala","Mysore Masala Dosa","mint chutney in bowl","masala chai"]].flat()
export const categories=[
  ['Biryani',0,/biryani/],['Dosa',1,/dosa/],['Paneer',2,/paneer/],['Noodles',3,/noodles/],
  ['Street food',4,/puri|chaat|pav|dabeli|bhature|kathi/],['Desserts',5,/jamun|brownie|rasmalai|chikki|custard/],
  ['Thali',6,/thali/],['Healthy',7,/salad|sprouts|millet|grilled|upma/],
  ['Dal',11,/\bdal\b/],['Idli',9,/idli/],['Paratha',13,/paratha/],['Rice',20,/rice/],
  ['Chole',14,/chole/],['Pav Bhaji',8,/pav bhaji/],['Vada',22,/vada/],['Bhel',24,/bhel/],['Manchurian',12,/manchurian/],
  ['Jamun',5,/jamun/],['Khichdi',26,/khichdi/],['Salads',16,/salad/],['Chicken',33,/chicken/],['Seafood',37,/crab|fish|prawn/],['Eggs',42,/egg/],['Upma',17,/upma/]
]
export const labels=['Recommended','Fastest first','Top rated','Price · low to high','Price · high to low']
const synonyms={
 'बिरयानी':'biryani','बिरयानीं':'biryani','बिरयानी चाहिए':'biryani','बिरयानी चावल':'biryani','चावल':'rice','पनीर':'paneer','दाल':'dal',
 'डोसा':'dosa','दोसा':'dosa','थाली':'thali','इडली':'idli','चिकन':'chicken','अंडा':'egg','मछली':'fish','शाकाहारी':'veg',
 'वेज':'veg','जैन':'jain','चाइनीज':'chinese','चाइनीज़':'chinese','चीनी खाना':'chinese','पाव भाजी':'pav bhaji','नूडल्स':'noodles','छोले':'chole',
 'सलाद':'salad','मीठा':'desserts','मिठाई':'desserts','मसालेदार':'spicy','तीखा':'spicy','कम तीखा':'mild','मिनट':'min',
 'मूंगफली':'peanut','दूध':'dairy','ग्लूटेन':'gluten','बिना':'without','कम से कम':'','रुपये':'rs','से कम':'under','के अंदर':'under','रुपए':'rs','चाहिए':'','कुछ':'','मुझे':'','भाई':'','खाना':'',
 'gulab jamun':'gulab jamun','briyani':'biryani','biriyani':'biryani','dosai':'dosa','panner':'paneer','noodles':'noodles',
 'sweets':'desserts','meetha':'desserts','mithai':'desserts','teekha':'spicy','tikha':'spicy','bina':'without','moongfali':'peanut'
}
const allergies={peanut:'peanuts?|groundnuts?',egg:'eggs?',tree_nut:'tree nuts?|cashews?|almonds?',gluten:'gluten|wheat',shellfish:'shellfish|prawns?|crab',dairy:'dairy|milk',soy:'soy|soya'}
export function parse(input){
  let q=input.toLowerCase().normalize('NFC').replace(/[०-९]/g,c=>String(c.charCodeAt(0)-2406)).replace(/[,.?!।]/g,' ')
  for(const key of Object.keys(synonyms).sort((a,b)=>b.length-a.length)){
    if(/[a-z]/.test(key)) q=q.replace(new RegExp('\\b'+key+'\\b','g'),synonyms[key])
    else q=q.replaceAll(key,synonyms[key])
  }
  q=q.replace(/\s+/g,' ').trim()
  q=q.replace(/(no |without |avoid |allergic to )((?:peanuts?|milk|eggs?|soy|gluten|dairy|tree nuts?|shellfish)(?:\s+(?:and )?(?:peanuts?|milk|eggs?|soy|gluten|dairy|tree nuts?|shellfish)\b)+)/g,(_,prefix,group)=>group.replace(/(?:peanuts?|milk|eggs?|soy|gluten|dairy|tree nuts?|shellfish)\b/g,v=>prefix+v))
  const avoid=[]
  for(const [name,expr] of Object.entries(allergies)){
    const exclusion=new RegExp('(?:no|without|avoid|allergic to|exclude|except) (?:'+expr+')\\b|(?:'+expr+')[ -](?:free|nahi|नहीं)','g')
    q=q.replace(exclusion,()=>{avoid.push(name);return ' '})
  }
  q=q.replace(/\b(?:no nuts|nut free|nut-free|without nuts)\b/g,()=>{avoid.push('peanut','tree_nut');return ' '})
  let eta=Infinity, cap=Infinity
  q=q.replace(/(?:within |in |under )?(\d+)\s*(?:min(?:ute)?s?|mins)\b/g,(_,n)=>{eta=+n;return ' '})
  q=q.replace(/(?:under|below|within|budget|upto|up to|less than|max|₹|rs)\s*(?:₹|rs)?\s*(\d+)|(\d+)\s*(?:rs|rupees|ke andar|under|se kam|₹)/g,(_,a,b)=>{cap=Math.min(cap,+(a||b));return ' '})
  const diet=/\bnon[ -]?veg(?:etarian)?\b/.test(q)?'nonveg':/\bjain\b/.test(q)?'jain':/\bveg(?:etarian)?\b/.test(q)?'veg':''
  const mild=/\b(not spicy|less spicy|kam spicy|mild)\b/.test(q)
  const spicy=!mild&&/\b(spicy|hot|fiery)\b/.test(q)
  const light=/\b(light|healthy|protein)\b/.test(q)
  const sweet=/\b(sweet|desserts?|chocolate)\b/.test(q)
  q=q.replace(/\b(non[ -]?veg(?:etarian)?|veg(?:etarian)?|jain|less|not|kam|spicy|hot|fiery|mild|light|healthy|protein|sweet|desserts?|find|please|bring|near|show|me|my|something|i|want|a|some|order|food|breakfast|lunch|dinner|dishes|dish|any|for|under|the|and|in|within|with|rs|bhai|kuch|ke|andar|wala|chahiye|mujhe|mangwa|de|khana|dikhao|hai|se|to|batao|do)\b/g,' ')
  return {words:q.trim().split(/\s+/).filter(Boolean),diet,spicy,mild,light,sweet,eta,cap,avoid}
}
export const baseName=d=>d.name.split(' (')[0]
export function findDishes(list,state,override=null){
  const p=parse(state.term)
  const wanted=override?.query?.toLowerCase().trim().split(/\s+/).filter(Boolean)||p.words
  let score=x=>x.rating-x.eta_minutes/120-x.price/2200
  const match=list.filter(x=>{
    const name=baseName(x).toLowerCase()
    if(state.kitchen&&state.kitchen!==x.restaurant_id)return false
    if(state.category!=null&&!categories[state.category][2].test(name))return false
    if(state.veg&&x.veg_type!=='veg'||p.diet==='veg'&&x.veg_type!=='veg'||p.diet==='nonveg'&&x.veg_type!=='nonveg'||p.diet==='jain'&&(!x.jain_friendly||x.veg_type!=='veg'))return false
    if((state.spicy||p.spicy)&&x.spice_level<4||p.mild&&x.spice_level>2)return false
    if(x.price>Math.min(p.cap,state.cheap?250:Infinity,override?.max_price??Infinity)||x.eta_minutes>Math.min(p.eta,state.fast?30:Infinity,override?.max_eta_minutes??Infinity))return false
    if(state.top&&x.rating<4.5||p.avoid.some(a=>x.allergens.includes(a)))return false
    if(p.sweet&&!categories[5][2].test(name)||p.light&&!categories[7][2].test(name))return false
    if(override?.cuisine&&override.cuisine!==x.cuisine)return false
    if(x.spice_level<(override?.min_spice??1)||x.spice_level>(override?.max_spice??5))return false
    const vendor=x.restaurant.toLowerCase()
    if(wanted.length&&wanted.every(word=>vendor.includes(word))&&wanted.some(w=>w.length>=3)&&!photos.some(n=>wanted.every(w=>n.toLowerCase().includes(w))))return true
    return wanted.every(w=>x.name.toLowerCase().includes(w)||['north','south','indian','chinese','street','seafood'].includes(w)&&x.cuisine.toLowerCase().includes(w))
  })
  match.sort([(a,b)=>score(b)-score(a),(a,b)=>a.eta_minutes-b.eta_minutes,(a,b)=>b.rating-a.rating,(a,b)=>a.price-b.price,(a,b)=>b.price-a.price][state.sort])
  if(state.sort||state.kitchen)return match
  const unique=new Set(),first=[],others=[]
  for(const x of match){
    const n=baseName(x)
    if(unique.has(n))others.push(x)
    else {first.push(x);unique.add(n)}
  }
  if(!state.term&&!state.category&&state.category!==0&&!state.saved){
    // Give the first row contrasting cuisines, avoiding repeated plates.
    const lead=[/biryani/i,/masala dosa/i,/paneer butter|kadai paneer/i,/noodles|manchurian/i].map(re=>first.find(d=>re.test(d.name))).filter(Boolean)
    return [...new Set([...lead,...first]),...others]
  }
  return first.concat(others)
}
