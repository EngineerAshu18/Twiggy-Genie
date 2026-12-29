import {photos} from './search.mjs'
import {regionalDishes} from './regional-dishes.mjs'

const aliases={
 'liti chokha':'litti chokha','litti choka':'litti chokha','litti chokhaa':'litti chokha','litti chokha':'litti chokha',
 'लिट्टी चोखा':'litti chokha','लिट्टी':'litti chokha','लिटी चोखा':'litti chokha','बिरयानी':'biryani','बिरयानीं':'biryani','ब्रियानी':'biryani','पनीर':'paneer','डोसा':'dosa','दोसा':'dosa','इडली':'idli','दाल मखनी':'dal makhani','छोले भटूरे':'chole bhature','पाव भाजी':'pav bhaji','समोसा':'samosa','मोमोज':'momos','मॉमोज':'momos','गुलाब जामुन':'gulab jamun','चिकन':'chicken','पराठा':'paratha',
 'briyani':'biryani','biriyani':'biryani','panner':'paneer','chola bhatura':'chole bhature','dosa masala':'masala dosa','liti':'litti','haiu':'hai','chaiye':'chahiye','chahie':'chahiye','khana h':'khana hai'
}
export const normalize=t=>{
 let s=String(t).toLowerCase().normalize('NFC').replace(/[०-९]/g,c=>String(c.charCodeAt(0)-2406)).replace(/[,.!?।]/g,' ').replace(/\s+/g,' ').trim()
 for(const [a,b] of Object.entries(aliases).sort((a,b)=>b[0].length-a[0].length))
  s=/^[a-z ]+$/.test(a)?s.replace(new RegExp('\\b'+a+'\\b','g'),b):s.replaceAll(a,b)
 return s
}
const catalog=[...new Set([...photos,...Object.keys(regionalDishes), 'litti chokha','paneer','biryani','dosa','chicken','salad','noodles','idli','chaat','thali','paratha','puri','rice','khichdi','vada','brownie','fish','mutton','pav','chole','rasmalai','dal','momos','samosa'].map(x=>x.toLowerCase()))].sort((a,b)=>b.length-a.length)
export function detectDish(input){
 const t=' '+normalize(input)+' '
 return catalog.find(x=>t.includes(' '+x+' '))||''
}
export function regionFor(name){const n=Object.keys(regionalDishes).find(x=>x.toLowerCase()===name.toLowerCase());return n?regionalDishes[n]:[]}
export function language(input,previous=''){
 const t=input.toLowerCase()
 if(/[\u0900-\u097f]/.test(t))return 'hi'
 if(/\b(?:mujhe|khana|khao|chahiye|chaiye|bhai|yaar|kya|kaise|kaisa|ho|hai|hain|theek|haan|nahi|namaste|shukriya|batao|dikhao|mangwa|sasta|saste|sasti|sastey|btao|bataiye|kaisi|bhookh|bhook|khane|khaane|mast|badhiya|badiya|teekha|bahut|kuch|aaj|kar|chalo|achha|accha|bina|mat|aur|madad|maaf|chhodo)\b/.test(t))return 'hinglish'
 if(/^(yes|no|ok|okay|thanks|more|first|second|third|1|2|3)[.! ]*$/.test(t)&&previous)return language(previous)
 return 'en'
}
export function choose(lang,en,hinglish,hi){return lang==='hi'?hi:lang==='hinglish'?hinglish:en}
export const isApproval=t=>/^(yes|haan|ha|confirm|yes please|हाँ|हां|haan kar do|yes confirm)$/.test(normalize(t))
export const wantsOptions=t=>/\b(?:khana hai|khaana hai|chahiye|want to eat|feel like|craving|looking for|kya milega|mil sakta|dikhao|recommend|options|can i get|can you show|is there|would like to try|show me|suggest me|price|cost|how much|kitne ka|kitna ka|available|where can i|kahan milega|kaha milega)\b|खाना है|चाहिए|दिखाओ|मिल सकता|क्या मिलेगा/.test(t)
// Separate requests for suggestions from instructions to change the bag.
export function mealRequest(t){
 if(/\b(?:add|order|mangwa|mangwao|swap|replace|remove|checkout|cancel|reorder)\b|ऑर्डर|मंगवा/.test(t))return ''
 const price=/\b(?:sast(?:a|i|e|ey)|cheap(?:er|est)?|affordable|inexpensive|budget[ -]friendly|kam (?:paise|daam|price) mein)\b|सस्त[ाेी]/.test(t)
 const food=/\b(?:khaa?n[ae]|khaun|khau|bhookh?|snacks?|meal|food|dinner|lunch|breakfast|nashta)\b|खान[ाे]|खाऊँ|नाश्ता/.test(t)
 const asking=/\b(?:batao|btao|bataiye|bata|dikhao|dikha|suggest|recommend|chahiye|options|kuch|koi|kya|something|show|find)\b|बताओ|दिखाओ|कुछ|क्या/.test(t)
 if(price)return 'budget'
 if(/^(?:a |ek )?(?:snacks?|nashta|poora meal|proper meal|full meal|meal|khaana|khana)$/.test(t))return 'browse'
 if((food&&asking)||/\b(?:kuch|koi)\s+(?:ac+h+a|badhiya|badiya|mast|tasty)\b/.test(t))return 'browse'
 return ''
}
export function smallTalk(input,lang){
 // Only trim conversational fillers for complete greetings, never for dish parsing.
 const t=normalize(input).replace(/^(?:(?:aur|arey|arre|bhai|yaar|genie|bro|aap|tum) )+/,'')
   .replace(/(?: (?:bhai|yaar|genie|bro|aap|tum))+$/,'').trim()
 const l=(en,h,hi)=>choose(lang,en,h,hi)
 if(/\b(fuck you|fuck off|idiot|stupid|useless|shut up|bekar|bakwas|bakwaas|chutiya|gandu)\b|बकवास|बेकार/.test(t)&&!detectDish(t))
  return l('Sorry this has been frustrating. Tell me what went wrong or the dish you were trying to find, and I’ll try a different approach.','Sorry yaar, lagta hai experience achha nahi raha. Batao kya galat hua ya kaunsi dish chahiye thi, main dobara try karta hoon.','माफ़ कीजिए, आपका अनुभव अच्छा नहीं रहा। बताइए क्या गलत हुआ या कौन-सा व्यंजन चाहिए था, मैं फिर कोशिश करूँगा।')
 if(/^(?:hi|hey|hello|hello genie|hey genie|hi genie|namaste|namaskar|hii+|good morning|good evening|good afternoon|नमस्ते|नमस्कार)[ !]*$/.test(t))
  return l('Hey! Glad you’re here. How’s your day going? If you’re hungry, tell me what sounds good.','Hey! Kaise ho? Bhookh lagi hai toh apne mann ki dish batao.','नमस्ते! कैसे हैं आप? भूख लगी है तो अपनी पसंद का व्यंजन बताइए।')
 if(/^(?:how are you|how r u|how is it going|how are you doing|kais[aei] (?:ho|hai|hain)|kya haal(?: chaal)?(?: hai| hain)?|kya (?:chal raha|chal rha|scene) hai|कैसे हो|कैसे हैं|क्या हाल है|sab badhiya)[ !]*$/.test(t))
  return l('I’m doing well, thanks for asking! How about you? In the mood to eat something today?','Main badhiya hoon! Tum kaise ho?','मैं बढ़िया हूँ, पूछने के लिए धन्यवाद! आप कैसे हैं? आज कुछ खाने का मन है?')
 if(/^(?:main |mai |hum )?(?:bhi )?(?:bilkul |ekdum |ekdam )?(?:theek|thik|mast|badhiya|badiya|accha|achha)(?: hu| hun| hoon| hain)?$/.test(t))
  return l('Glad to hear it! What are you in the mood for?','Sahi hai! Aaj kya khane ka mann hai?','बढ़िया! आज क्या खाने का मन है?')
 if(/^(?:thanks|thank you|thank you so much|thx|shukriya|dhanyavad|धन्यवाद|शुक्रिया|great|nice|awesome|badhiya|theek hai|ok|okay|accha|achha|अच्छा|ठीक है)[ !]*$/.test(t))
  return l('Anytime! Let me know if you want to compare dishes or need anything else.','Bilkul! Agar aur options dekhne hain ya koi help chahiye toh bata dena.','ज़रूर! और विकल्प चाहिए या कोई मदद चाहिए तो बताइए।')
 if(/^(?:bye|goodbye|see you|good night|alvida|अलविदा)[ !]*$/.test(t))
  return l('See you! Hope your next meal is a good one.','Phir milte hain! Apna khayal rakhna.','फिर मिलेंगे! अपना ख्याल रखिए।')
 if(/^(?:who are you|what can you do|how does this work|help|kya kar sakte ho|tum kaun ho|kaise use kare|तुम कौन हो|क्या कर सकते हो|मदद)[ !]*$/.test(t))
  return l('I’m Genie, your food assistant. Tell me a dish, budget, or delivery time in your own words. I’ll search menus, help edit your bag, and show a preview before you confirm a demo order.','Main Genie hoon, tumhara food assistant. Dish, budget ya delivery time normal language mein batao. Main menu check karunga, cart edit karunga aur demo order se pehle preview dikhaunga.','मैं Genie हूँ। व्यंजन, बजट या डिलीवरी समय अपनी भाषा में बताइए। मैं मेनू खोजूँगा, कार्ट में बदलाव करूँगा और पुष्टि से पहले डेमो ऑर्डर दिखाऊँगा।')
 if(/^(?:not hungry|i am not hungry|bhook nahi hai|bhookh nahi hai|भूख नहीं है|leave it|chhodo)[ !]*$/.test(t))
  return l('No problem. I won’t change your bag. Come back whenever you feel like eating.','Koi baat nahi. Cart waise hi rahega. Jab mann ho tab bata dena.','कोई बात नहीं। आपका कार्ट नहीं बदलेगा। जब मन हो तब बताइए।')
 if(/^(?:batao|sunao|kya kar rahe ho|kya kar rhe ho)$/.test(t))
  return l('I’m here to help you pick a meal. What sounds good?','Bas, tumhare saath baat kar raha hoon! Aaj kuch naya try karein?','बस आपसे बात कर रहा हूँ! आज कुछ नया आज़माएँ?')
 if(/^(?:i am hungry|i'm hungry|(?:mujhe |mujko )?(?:bahut |bohot )?bhookh? lagi (?:hai|h)|भूख लगी है|बहुत भूख लगी है|i am starving)[ !]*$/.test(t))return l('Let’s find you something good. Would you like a quick snack or a proper meal?','Chalo kuch achha dhoondhte hain. Snack chahiye ya poora meal?','चलिए कुछ अच्छा ढूँढते हैं। हल्का नाश्ता चाहिए या पूरा खाना?')
 if(/^(?:tell me a joke|joke sunao|एक जोक सुनाओ)[ !]*$/.test(t))return l('Why did the samosa go to school? It wanted to become a smart snack!','Samosa school kyun gaya? Smart snack banne ke liye!','समोसा स्कूल क्यों गया? स्मार्ट स्नैक बनने के लिए!')
 return null
}

// A question about food is not an instruction to purchase.
export function foodQuestion(input,dish,lang){
 if(!dish||/\b(?:price|cost|delivery|eta|available|kitna|kitne)\b|कीमत|कितना/.test(normalize(input))||!(/^(?:what (?:is|are)|tell me about|explain)\b|(?:kya hota hai|kya hai|kaise banta hai|कैसे बनता है|क्या होता है|क्या है)\s*$/.test(normalize(input))))return null
 const l=(en,h,hi)=>choose(lang,en,h,hi)
 if(dish==='litti chokha')return l('Litti chokha is a traditional Bihari dish: roasted wheat balls filled with sattu, served with mashed roasted vegetables. Recipes differ by kitchen. Want me to look for it near you?','Litti chokha Bihar ki traditional dish hai: sattu bhari gehun ki litti aur bhune hue sabziyon ka chokha. Har kitchen ki recipe alag ho sakti hai. Tumhare city mein dhoondhun?','लिट्टी चोखा बिहार का पारंपरिक व्यंजन है: सत्तू भरी गेहूँ की लिट्टी और भुनी सब्ज़ियों का चोखा। हर रसोई की रेसिपी अलग हो सकती है। आपके शहर में खोजूँ?')
 if(dish==='masala dosa'||dish==='dosa')return l('Dosa is a thin South Indian crepe, usually made from fermented rice and lentil batter. Masala dosa commonly has a spiced potato filling. Want to see menu options?','Dosa rice aur dal ke batter se bana South Indian crepe hota hai. Masala dosa mein aam taur par aloo ki filling hoti hai. Menu options dekhein?','डोसा चावल और दाल के घोल से बना दक्षिण भारतीय व्यंजन है। मसाला डोसा में आमतौर पर आलू की भराई होती है। मेनू विकल्प देखें?')
 return l('I can help you find '+dish+' and see the details listed on the menu. Would you like me to search for it in your city?',dish+' ke menu options aur details dhoondh sakta hoon. Tumhare city mein search karun?','मैं '+dish+' के मेनू विकल्प और विवरण खोज सकता हूँ। आपके शहर में खोजूँ?')
}

// Explicit constraints are interpreted locally even if the model is unavailable.
export function requestFilters(input){
 const t=normalize(input)
 const cap=t.match(/(\d+)\s*(?:rupaye|rupay|rupee(?:s)?|rs|रुपये|रुपए|रुपया|₹|ke andar|se kam|के अंदर|से कम)/i)
 const noOnionGarlic=/(?:\b(?:no|without|avoid|bina)\s+(?:onions?|garlic|pyaz|pyaaz|pyaj|pyaaj|piyaz|lahsun|lehsun|lasun)\b|बिना\s*(?:प्याज|प्याज़|लहसुन)|(?:onions?|garlic|pyaz|pyaaz|pyaj|pyaaj|lahsun|lehsun)\s+(?:nahi|nahin)|(?:प्याज|प्याज़|लहसुन)\s*नहीं)/i.test(t)
 const budget=cap?Number(cap[1]):Infinity
 return {budget,noOnionGarlic}
}
export const moreOptions=t=>/^(?:kuch aur(?: suggest karo| batao| dikhao)?|aur(?: options| suggest karo| dikhao| batao)|show more|anything else|something else|more options|another option|कुछ और(?: बताओ| दिखाओ| सुझाओ)?|और दिखाओ)(?:\s+.*)?$/.test(t)
export const orderReference=t=>/^(?:(?:please )?(?:order|add|take|get) (?:this|that|it)(?: one)?(?: please)?|(?:i want to order|i'll take) (?:this|that|it)(?: one)?|(?:isko|isey|ise|ye|yeh|usko|use|ye wala|woh wala) (?:order|add|cart mein add|mangwa|le lo|khana hai)(?: karna hai| kar do| karo| kardo| do)?|(?:इसे|इसको|यह|ये|वही)\s*(?:ऑर्डर|कार्ट में डाल|मंगा)(?:\s*(?:करना है|कर दो|करो|दो))?)$/.test(t)
export function findCity(input,names){
 const hindi={'लखनऊ':'Lucknow','बेंगलुरु':'Bengaluru','बैंगलोर':'Bengaluru','बंगलौर':'Bengaluru','दिल्ली':'Delhi','नई दिल्ली':'Delhi','मुंबई':'Mumbai','मुम्बई':'Mumbai','पुणे':'Pune','हैदराबाद':'Hyderabad','चेन्नई':'Chennai','पटना':'Patna','कोलकाता':'Kolkata','जयपुर':'Jaipur','अहमदाबाद':'Ahmedabad','वाराणसी':'Varanasi','कानपुर':'Kanpur','गया':'Gaya','नोएडा':'Noida','गुरुग्राम':'Gurugram','कोच्चि':'Kochi'}
 const raw=String(input)
 for(const [alias,name] of Object.entries(hindi).sort((a,b)=>b[0].length-a[0].length)){
  if(!names.includes(name))continue
  const m=raw.match(new RegExp('(?:^|\\s)'+alias+'\\s+में(?:\\s|$|[,.!?।])'))||raw.match(new RegExp('^'+alias+'[.!?। ]*$'))
  if(m)return {city:name,text:(raw.slice(0,m.index)+' '+raw.slice(m.index+m[0].length)).trim()||'कुछ बताओ'}
 }
 const escaped=[...names].sort((a,b)=>b.length-a.length).map(x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|')
 if(!escaped)return null
 const match=raw.match(new RegExp('^(?:(?:please\\s+)?(?:(?:change|switch|set)\\s+(?:city|location)\\s*(?:to\\s+)?|switch\\s+to\\s+)|(?:city|location)\\s+change\\s+karo\\s+|(?:ab|now)\\s+)('+escaped+')\\b\\s*','i'))||raw.match(new RegExp('(?:\\b(?:in|near|at|from|around|to)\\s+)('+escaped+')\\b','i'))||raw.match(new RegExp('\\b('+escaped+')\\s+(?:mein|me|में)(?:\\s|$|[,.!?])','i'))||raw.match(new RegExp('^('+escaped+')[.!? ]*$','i'))||raw.match(new RegExp('^('+escaped+')\\s+(?:ka|ki|ke)\\s+(?=khana\\b|food\\b|dishes?\\b)','i'))
 if(!match)return null
 const city=match[1].toLowerCase()==='bangalore'?'Bengaluru':names.find(x=>x.toLowerCase()===match[1].toLowerCase())||match[1]
 const text=(raw.slice(0,match.index)+raw.slice(match.index+match[0].length)).trim()
 return {city,text:!text||/^(?:dikhao|batao|show|khana(?: dikhao| batao)?|food)[.!? ]*$/i.test(text)?'Suggest a meal':text}
}
