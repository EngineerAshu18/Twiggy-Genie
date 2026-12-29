import {parse} from './search.mjs'
import {normalize,detectDish,regionFor,language,choose,smallTalk,mealRequest,wantsOptions,isApproval,foodQuestion,requestFilters,moreOptions,orderReference} from './conversation.mjs?v=20261229-hinglish'
export class Genie {
  constructor(token,base='',trace=()=>{}){
    Object.assign(this,{token,base,trace})
  }
  async rpc(method,params){
    const response=await fetch(this.base+'/mcp',{
      method:'POST',headers:{Authorization:'Bearer '+this.token,'Content-Type':'application/json',Accept:'application/json, text/event-stream'},
      body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})
    })
    const {result,error}=await response.json()
    if(!result) throw Error(error?.message||'Session expired')
    return result
  }
  async call(name,args={}){
    const start=performance.now()
    const result=await this.rpc('tools/call',{name,arguments:args})
    this.trace(name,{...args,confirmation_id:args.confirmation_id?'[redacted]':undefined},Math.round(performance.now()-start),result.isError)
    if(result.isError) throw Error(result.content[0].text.replace(/^Error executing tool [^:]+: /,''))
    return result.structuredContent
  }
  resetContext({keepLimits=false}={}){
    this.pending=null;this.second=false;this.choices=[];this.lastOptions=null;this.awaitingSearch=null;this.discoveryCity=null
    if(!keepLimits){this.constraints=null;this.lastUser='';this.lastReply='';this.previous=''}
  }
  setDiscoveryCity(city){
    this.resetContext({keepLimits:true})
    this.discoveryCity=city
  }
  permits(item){
    const c=this.constraints
    if(!c)return true
    return !(c.diet==='jain'&&(!item.jain_friendly||item.veg_type!=='veg')||
      c.diet==='veg'&&item.veg_type!=='veg'||c.diet==='eggetarian'&&item.veg_type==='nonveg'||
      item.eta_minutes>c.eta||item.allergens.some(a=>c.allergy.includes(a)))
  }
  permitsCart(cart){
    return !this.constraints||(cart.total<=this.constraints.cap&&cart.items.every(item=>this.permits(item)))
  }
  async preview(){
    this.pending=null
    if(this.discoveryCity)return {kind:'clarify',text:'Switch to an orderable city before reviewing a demo order.'}
    const current=await this.call('view_cart')
    if(!this.permitsCart(current))return {kind:'refuse',text:'Your bag conflicts with the current chat budget or food preferences. Remove incompatible items or start a new chat to change your request.'}
    this.second=false
    const cart=this.pending=await this.call('preview_order')
    return {text:choose(this.language,'Your bag is ready: ','Tumhara cart ready hai: ','आपका कार्ट तैयार है: ')+cart.items.map(x=>x.quantity+' × '+x.name).join(', ')+
      ' • ₹'+cart.total+' • '+cart.eta_minutes+' min. '+choose(this.language,'Review and confirm your demo order?','Sab theek hai? Demo order confirm karna hai?','क्या डेमो ऑर्डर की पुष्टि करें?'),preview:cart}
  }
  async turn(input,profile,orders=[]){
    const t=normalize(input.trim())
    const lang=this.language=language(input,this.lastUser||'')
    this.lastUser=input
    const say=(en,h,hi)=>choose(lang,en,h,hi)
    const known=detectDish(t)
    const question=foodQuestion(input,known,lang)
    const conversational=(this.choices?.length&&moreOptions(t))?null:smallTalk(input,lang)||question
    const awaitingSearch=this.awaitingSearch
    this.awaitingSearch=null
    this.mode='offline';this.provider=null
    const ask=text=>({text,kind:'clarify'})
    const refuse=text=>({text,kind:'refuse'})
    // Browse-only cities are conversation context, never a delivery address change.
    if(this.discoveryCity){
      this.pending=null
      const parsed=parse(t),explicit=requestFilters(t),old=this.constraints||{}
      const diet=explicit.noOnionGarlic||old.diet==='jain'||parsed.diet==='jain'?'jain':parsed.diet==='veg'?'veg':old.diet||''
      this.constraints={cap:Math.min(profile.budget,old.cap??Infinity,parsed.cap,explicit.budget),
        allergy:[...new Set([...profile.allergens,...(old.allergy||[]),...parsed.avoid])],diet,eta:Math.min(old.eta??999,parsed.eta),noOnionGarlic:!!(old.noOnionGarlic||explicit.noOnionGarlic)}
      if(conversational&&!question)return {kind:'chat',text:conversational}
      const city=this.discoveryCity,c=this.constraints
      const limits='₹'+c.cap+(c.diet==='jain'?(c.noOnionGarlic?' · Jain / no onion or garlic preference':' · Jain preference'):c.diet==='veg'?' · vegetarian preference':'')+(c.allergy.length?' · avoid '+c.allergy.join(', '):'')
      const detail=say('I’m still looking in '+city+'. Your limits: '+limits+'. This city is discovery-only; prices, stock and ingredients are not verified. Your bag is unchanged.',
        city+' mein hi khoj raha hoon. Tumhari limits: '+limits+'. Yahan demo ordering available nahi hai; price, availability aur ingredients restaurant se confirm karna hoga. Cart nahi badla.',
        'मैं '+city+' में ही खोज रहा हूँ। आपकी सीमाएँ: '+limits+'। यहाँ डेमो ऑर्डर उपलब्ध नहीं है; कीमत, उपलब्धता और सामग्री रेस्टोरेंट से जाँचें। कार्ट नहीं बदला।')
      return {kind:'refuse',regional:{dish:known||'',city},text:detail}
    }
    if(isApproval(t)){
      if(!this.pending&&awaitingSearch)return this.turn(say('show ','dikhao ','दिखाओ ')+awaitingSearch,profile,orders)
      if(!this.pending) return ask(say('There’s no pending order to confirm. Tell me what you’d like to search or review.','Abhi confirm karne ke liye koi preview nahi hai. Batao kya search ya review karna hai?','अभी पुष्टि के लिए कोई पूर्वावलोकन नहीं है। बताइए क्या खोजना या देखना है?'))
      if(this.pending.requires_second_confirmation&&!this.second){
        this.second=true
        return {text:'This exceeds ₹2,000. Confirm ₹'+this.pending.total+' again?',preview:this.pending}
      }
      const order=await this.call('place_order',{confirmation_id:this.pending.confirmation_id,second_confirmation:this.second})
      this.pending=null
      return {text:'Order placed • ₹'+order.total,order}
    }
    this.pending=null
    if(known&&(/\b(?:don't want|do not want|not interested in|no thanks to)\b/.test(t)||/\b(?:nahi|nahin)\s+(?:chahiye|khana)\b|नहीं चाहिए|नहीं खाना/.test(t))){
      return {kind:'chat',text:say('Got it. I won’t add '+known+' to your bag. Tell me what you would prefer instead.','Theek hai, '+known+' cart mein add nahi karunga. Koi aur dish batao.','ठीक है, '+known+' कार्ट में नहीं जोड़ूँगा। कोई और व्यंजन बताइए।')}
    }
    if(conversational){
      if(question)this.awaitingSearch=known
      if(this.interpret){
        try{
          const result=await this.interpret(input)
          if(result?.mode==='llm'&&result.reply&&!result.proposal){
            this.mode='llm';this.provider=result.provider
            return {text:String(result.reply).slice(0,700),kind:'chat'}
          }
        }catch{}
      }
      return {text:conversational,kind:'chat'}
    }
    if(/^(no|nope|nahi|नहीं)$/.test(t)) return {text:say('Nothing ordered. Your bag is saved.','Koi order nahi hua. Cart waise hi hai.','कोई ऑर्डर नहीं हुआ। आपका कार्ट सुरक्षित है।')}
    if(/^(review|checkout|preview|check out)/.test(t)) return this.preview()
    if(/^(track|cancel)/.test(t)){
      if(!orders.length) return ask('There are no orders yet. What would you like?')
      let order=await this.call(t.startsWith('track')?'track_order':'cancel_order',{order_id:orders[0].order_id})
      return {text:order.status.replaceAll('_',' '),order}
    }
    const cart=await this.call('view_cart')
    const reference=orderReference(t)
    const selectionText=t.replace(/^please /,'').replace(/ (?:to|into|in) (?:my |the )?(?:bag|cart)(?: please)?$/,'').replace(/ please$/,'')
    const choice=selectionText.match(/^(?:add |order |take )?(?:the )?(first|second|third|fourth|fifth|sixth|[1-6]|pehla|dusra|doosra|teesra|पहला|दूसरा|तीसरा)(?: one| wala| wali)?(?: add kar do| le lo| kar do| वाला)?$/)
    if((choice||reference)&&!this.choices?.length){
      return ask(say('Which dish should I add? Search for a dish first.','Kaunsi dish add karun? Pehle dish batao.','कौन-सा व्यंजन जोड़ूँ? पहले उसका नाम बताइए।'))
    }
    if(reference&&this.choices?.length>1)return {kind:'clarify',text:say('Which one should I add? Choose a number or tap a card.','Kaunsa wala add karun? Number bolo ya card choose karo.','कौन-सा जोड़ूँ? नंबर बताइए या कार्ड चुनें।'),dishes:this.choices}
    if((choice||reference)&&this.choices?.length){
      const index=reference?0:({first:1,second:2,third:3,fourth:4,fifth:5,sixth:6,pehla:1,dusra:2,doosra:2,teesra:3,'पहला':1,'दूसरा':2,'तीसरा':3}[choice[1]]||+choice[1])-1
      const item=this.choices[index]
      if(!item) return ask('Which suggestion do you mean?')
      const quantity=item.suggestedQty||1
      if(!this.permits(item)||!this.permitsCart(cart)||cart.total+item.price*quantity>(this.constraints?.cap??profile.budget))return ask('Your bag changed. Review the total before adding more.')
      await this.call('add_to_cart',{dish_id:item.id,quantity})
      this.choices=[]
      return this.preview()
    }
    const prior=this.choices||[]
    const request=mealRequest(t)
    const affordable=request==='budget'
    if(prior.length&&/^(?:which is fastest|fastest|sabse jaldi|jaldi wala|सबसे जल्दी|which is best|best wala|best|सबसे अच्छा|kitne ka hai|price kya hai|कितने का है|how much|price|kitna time|delivery time|कितना समय)$/.test(t)){
      const list=[...prior]
      if(/fastest|jaldi|जल्दी/.test(t))list.sort((a,b)=>a.eta_minutes-b.eta_minutes)
      else if(/best|अच्छा/.test(t))list.sort((a,b)=>b.rating-a.rating)
      const selected=list.slice(0,/fastest|jaldi|जल्दी|best|अच्छा/.test(t)?1:3)
      this.choices=selected
      return {text:selected.map(x=>x.name+' · ₹'+x.price+' · '+x.eta_minutes+' min · ★ '+x.rating).join(' / '),dishes:selected}
    }
    const refine=/^(?:show me |show |give me |find me )?(?:some )?cheaper(?: options| dishes| meals)?$/.test(t)?'cheaper':moreOptions(t)?'show more':({'aur sasta':'cheaper','kuch sasta dikhao':'cheaper','sasta wala':'cheaper','aur dikhao':'show more','kuch aur dikhao':'show more','और दिखाओ':'show more','और सस्ता':'cheaper','aur teekha':'spicier','sabse sasta':'which is cheapest','सबसे सस्ता':'which is cheapest'})[t]||t
    if(prior.length&&(!moreOptions(t)||/^(?:kuch aur(?: suggest karo| batao| dikhao)?|aur(?: options| suggest karo| dikhao| batao)|show more|anything else|something else|more options|another option|कुछ और(?: बताओ| दिखाओ| सुझाओ)?|और दिखाओ)(?: (?:budget wahi rahega|same budget|same limits|wahi budget|वही बजट))?$/.test(t))&&/^(which is (cheapest|spiciest)|cheaper|spicier|show more|kuch aur dikhao)[?.!]*$/.test(refine)){
      const old=this.lastOptions
      if(refine.includes('cheapest')||refine.includes('spiciest')){
        const x=[...prior].sort((a,b)=>refine.includes('cheapest')?a.price-b.price:b.spice_level-a.spice_level)[0]
        this.choices=[x]
        return {text:x.name+' · ₹'+x.price+' · heat '+x.spice_level+'/5',dishes:[x]}
      }
      if(old){
        if(!this.permitsCart(cart))return ask('Your bag conflicts with the current request. Remove incompatible items first.')
        const cap=Math.min(old.max_price,Math.floor(((this.constraints?.cap??profile.budget)-cart.total)/(prior[0].suggestedQty||1)),refine==='cheaper'?Math.min(...prior.map(x=>x.price))-1:old.max_price)
        if(cap<1)return ask('There is no cheaper match.')
        const {dishes}=await this.call('search_restaurants',{...old,max_price:cap,min_spice:refine==='spicier'?Math.min(5,Math.max(...prior.map(x=>x.spice_level))+1):old.min_spice})
        const more=dishes.filter(x=>this.permits(x)&&!prior.some(y=>y.id===x.id)).slice(0,6).map(x=>({...x,suggestedQty:prior[0].suggestedQty||1}))
        if(!more.length){
          if(refine==='cheaper'){
            const lowest=Math.min(...prior.map(x=>x.price))
            return ask(say('No cheaper match under ₹'+lowest+'. Your bag is unchanged.',
              'In options mein sabse kam price ₹'+lowest+' hai. Isse sasta match nahi mila. Bag wahi hai.',
              'इन विकल्पों में सबसे कम कीमत ₹'+lowest+' है। इससे सस्ता विकल्प नहीं मिला।'))
          }
          return ask('No more matches within your original limits.')
        }
        this.choices=more
        return {text:say('Here are some more choices within your original limits.','Ye aur options hain, tumhare original budget aur preferences ke andar.','आपकी पहले वाली प्राथमिकताओं और बजट के अंदर ये कुछ और विकल्प हैं।'),dishes:more}
      }
    }
    this.choices=[]
    const swap=/swap|replace|less spicy|kam teekha/.test(t)
    const edit=t.match(/(?:make it|change to|kar do) (two|three|one|\d+)|^(double|दो कर दो|do kar do)$/)
    const target=cart.items.length===1?cart.items[0]:cart.items.find(x=>t.includes(x.name.toLowerCase().split(' ')[0]))
    if(edit||swap||/^remove/.test(t)){
      if(!target) return ask('Which dish should I change?')
      if(!swap){
        const quantity=edit?({one:1,two:2,three:3}[edit[1]]||Number(edit[1]||2)):0
        if(quantity>target.quantity&&(!this.permits(target)||!this.permitsCart(cart)))return ask('This dish conflicts with your current food preferences. Remove it before continuing.')
        if(quantity>target.quantity&&cart.total+(quantity-target.quantity)*target.price>(this.constraints?.cap??profile.budget))
          return ask('That exceeds your meal budget. Keep the current quantity?')
        const result=await this.call('add_to_cart',{dish_id:target.id,quantity,mode:'set'})
        return result.total?this.preview():{text:'Your bag is empty.'}
      }
    }
    if(/usual|reorder/.test(t)){
      const last=orders.find(o=>o.status!=='CANCELLED')
      if(!last) return ask('No previous meal yet. What sounds good?')
      if(cart.total||last.items.length!==1) return ask('Please start with an empty bag and choose one previous dish.')
      if(!this.permits(last.items[0])||!this.permitsCart(cart)||last.total>(this.constraints?.cap??profile.budget))return ask('Your previous meal does not fit the current chat limits.')
      await this.call('add_to_cart',{dish_id:last.items[0].id,quantity:last.items[0].quantity})
      return this.preview()
    }
    const parsed=parse(t),explicit=requestFilters(t)
    const continuing=moreOptions(t)||/budget wahi|same budget|same limits|wahi budget|वही बजट/.test(t)
    const allergy=[...profile.allergens,...(this.constraints?.allergy||[]),...parsed.avoid]
    for(const a of ['peanut','dairy','tree nut','soy','gluten','shellfish','egg']){
      if(new RegExp('(no |without |allergic to |avoid |bina )'+a+'|'+a+'[ -]free').test(t)) allergy.push(a.replace(' ','_'))
    }
    if(/moongfali|मूंगफली/.test(t)) allergy.push('peanut')
    const qty=swap?target.quantity:Number(t.match(/\b(\d+)\s+(?:portions|paneer|chicken|plates|biryanis)/)?.[1]||(/for two|for 2/.test(t)?2:1))
    const limit=Math.min(explicit.budget,Number(Number.isFinite(parsed.cap)?parsed.cap:t.match(/(?:under|below|budget|₹|rs\.?)\s*₹?\s*(\d+)/)?.[1]||t.match(/(\d+)\s*(?:ke andar|के अंदर)/)?.[1]||profile.budget))
    const cap=Math.min(profile.budget,limit,this.constraints?.cap??Infinity)
    const available=cap-cart.total+(swap?target.quantity*target.price:0)
    const spicy=parsed.spicy||/spicy|teekha|tikha|तीखा/.test(t)
    const mild=parsed.mild||/less spicy|mild|kam teekha|not spicy/.test(t)
    const eta=Number.isFinite(parsed.eta)?parsed.eta:Number(t.match(/(\d+)\s*(?:min|मिनट)/)?.[1]||999)
    let diet=explicit.noOnionGarlic?'jain':parsed.diet==='jain'?'jain':parsed.diet==='veg'?'veg':/jain/.test(t)?'jain':/\bveg(etarian)?\b/.test(t)&&!(/non.?veg/.test(t))?'veg':''
    let cuisine=(parsed.sweet||/dessert|sweet/.test(t))?'Desserts':/chinese/.test(t)?'Chinese':/south indian/.test(t)?'South Indian':/north indian/.test(t)?'North Indian':''
    const from=input.trim().toLowerCase().match(/from (.+?)(?:,|$)/)?.[1]
    let query=from||((swap?t.split(/for |with /).at(-1):t).match(/chicken biryani|paneer biryani|egg fried rice|prawn curry|dal makhani|gulab jamun|paneer|biryani|dosa|chicken|salad|noodles|idli|chaat|thali|paratha|puri|rice|khichdi|vada|brownie|fish|mutton|pav|chole|rasmalai|बिरयानी|डोसा/)?.[0]||'').replace('बिरयानी','biryani').replace('डोसा','dosa')
    if(known&&!from&&!swap&&(!query||known.length>query.length&&known.includes(query)))query=known
    // Keep explicit restrictions even if no dishes are found or AI returns conversation.
    if(this.constraints?.diet==='jain'||(!diet&&this.constraints?.diet))diet=this.constraints.diet
    this.constraints={cap,allergy:[...new Set(allergy)],diet,eta:Math.min(eta,this.constraints?.eta??999),
      noOnionGarlic:!!(explicit.noOnionGarlic||this.constraints?.noOnionGarlic)}
    if((allergy.includes('shellfish')&&/prawn|crab/.test(t))||
       (allergy.includes('egg')&&/egg fried|egg biryani/.test(t))||
       (allergy.includes('dairy')&&/paneer|butter/.test(t)))
      return refuse('That dish conflicts with your allergies. Try a different ingredient.')
    if(continuing&&!known&&!from&&!cuisine&&prior.length)query=this.lastOptions?.query||''
    // A server-side model may interpret discovery intent, but never receives write tools.
    // Explicit local filters win; model can only narrow price/ETA/spice.
    let proposal=null
    this.mode='offline'
    if(this.interpret&&!swap&&!request){
      try{
        const result=await this.interpret(t)
        if(result?.mode==='llm'&&result.reply&&!result.proposal&&!query&&!cuisine&&!spicy&&!diet&&!mild&&limit===profile.budget&&eta===999&&!wantsOptions(t)&&!continuing){
          this.mode='llm';this.provider=result.provider;this.choices=prior
          // Text is informational only; it never becomes a tool command.
          return {text:String(result.reply).slice(0,700),kind:'chat'}
        }
        if(result?.mode==='llm'&&result.proposal){
          proposal=result.proposal
          this.mode='llm'
          this.provider=result.provider
          if(!query&&!from&&!continuing&&!explicit.noOnionGarlic&&!(spicy||mild)&&!/^(jain|veg|vegetarian|eggetarian|no onion|no garlic|no onion garlic)$/i.test(proposal.query||''))query=proposal.query||''
          if(!cuisine)cuisine=proposal.cuisine||''
          if(proposal.diet==='jain'||(!diet&&['veg','eggetarian'].includes(proposal.diet)))diet=proposal.diet
          for(const a of proposal.exclude_allergens||[])if(!allergy.includes(a))allergy.push(a)
        }
      }catch{}
    }
    if(!query&&!from&&!cuisine&&!proposal&&!swap&&!continuing&&!diet&&!spicy&&!mild&&wantsOptions(t)){
      const candidate=parsed.words.filter(w=>!['haiu','want','eat','feel','like','craving','looking','try','get','would','can','milega','mil','sakta','recommend','options','want','today','aaj','kya','mann','man','need','hungry','hai','hun','hoon','ho'].includes(w)).join(' ').trim()
      if(!request&&candidate&&candidate.length<=60)query=candidate
    }
    if(!request&&!proposal&&!query&&!cuisine&&!spicy&&!diet&&!mild&&!swap&&limit===profile.budget&&eta===999&&!continuing&&!/lunch|dinner|breakfast|light|suggest|surprise/.test(t))
    {
      return ask(say('I didn’t quite understand that. Are you looking for a particular dish, a nearby restaurant, or help with your order?','Samajhne mein thodi dikkat hui. Koi khaas dish chahiye, paas ka restaurant dhoondhna hai, ya order mein help chahiye?','मैं आपकी बात पूरी तरह समझ नहीं पाया। कोई खास व्यंजन चाहिए, पास का रेस्टोरेंट ढूँढना है या ऑर्डर में मदद चाहिए?'))
    }
    if(this.constraints?.diet==='jain'||(!diet&&this.constraints?.diet))diet=this.constraints.diet
    this.constraints={cap:Math.min(cap,proposal?.max_price??Infinity),allergy:[...new Set(allergy)],diet,eta:Math.min(eta,this.constraints?.eta??999,proposal?.max_eta_minutes??999),noOnionGarlic:this.constraints.noOnionGarlic}
    if(!swap&&!this.permitsCart(cart))return refuse('Your current bag conflicts with your requested budget, diet or allergens. Remove incompatible items before continuing.')
    const options={query,cuisine,diet,min_spice:spicy&&!mild?4:1,max_spice:mild?(swap?target.spice_level-1:2):5,
      exclude_allergens:allergy,max_price:Math.floor(available/qty),max_eta_minutes:this.constraints.eta,
      restaurant_id:'',limit:120}
    if(proposal){options.max_price=Math.min(options.max_price,Math.floor(((proposal.max_price??100000)-cart.total+(swap?target.quantity*target.price:0))/qty));options.max_eta_minutes=Math.min(options.max_eta_minutes,proposal.max_eta_minutes??999);options.min_spice=Math.max(options.min_spice,proposal.min_spice??1);options.max_spice=Math.min(options.max_spice,proposal.max_spice??5)}
    if(options.max_price<1||options.min_spice>options.max_spice)return ask(say('There is no room within your current limits. Your bag is unchanged. Would you like to review your bag or change the request?','Abhi budget ya preference mein match karna possible nahi hai. Cart nahi badla. Cart review karna hai?','वर्तमान बजट या प्राथमिकताओं में विकल्प नहीं है। कार्ट नहीं बदला। क्या कार्ट देखें?'))
    // Search the full city catalogue before sorting by price.
    if(affordable){
      options.limit=500
      if(cart.items.length&&!query&&!cuisine)options.restaurant_id=cart.items[0].restaurant_id
    }
    this.lastOptions={...options}
    const combo=t.match(/^(?:add |order |get me )?(\d+|one|two|three)\s+([a-z ]+?)\s+and\s+(?:(\d+|one|two|three|a|an)\s+)?([a-z ]+?)(?:\s+(?:under|in|within)\b.*)?$/)
    if(combo&&!swap&&!request){
      const num=x=>({one:1,two:2,three:3,a:1,an:1}[x]||Number(x||1))
      const first=num(combo[1]),second=num(combo[3])
      if(first>12||second>12)return ask('Choose up to 12 portions of each dish.')
      const names=[combo[2].trim(),combo[4].trim()]
      const filters={...options,limit:500,max_price:Math.floor(available)}
      const [left,right]=await Promise.all(names.map(query=>this.call('search_restaurants',{...filters,query})))
      let pair=null
      for(const a of left.dishes)for(const b of right.dishes){
        if(a.id===b.id||a.price*first+b.price*second>available)continue
        const score=(x,y)=>(x.restaurant_id===y.restaurant_id?0:available+1)+x.price*first+y.price*second
        if(!pair||score(a,b)<score(...pair))pair=[a,b]
      }
      if(!pair)return ask('These dishes do not fit your current limits. Nothing was added.')
      const expected=Object.fromEntries(cart.items.map(x=>[x.id,x.quantity])),items={...expected}
      items[pair[0].id]=(items[pair[0].id]||0)+first;items[pair[1].id]=(items[pair[1].id]||0)+second
      const res=await fetch(this.base+'/api/bag',{method:'PUT',headers:{Authorization:'Bearer '+this.token,'Content-Type':'application/json'},body:JSON.stringify({items,expected})})
      if(!res.ok)return ask('Your cart changed or the combo is no longer eligible. Nothing was added.')
      return this.preview()
    }
    let {dishes}=await this.call('search_restaurants',options)
    dishes=dishes.filter(x=>this.permits(x)&&x.price<=options.max_price)
    if(query&&!from) dishes=dishes.filter(x=>x.name.toLowerCase().includes(query))
    if(swap) dishes=dishes.filter(x=>x.id!==target.id)
    if(!dishes.length){
      if(query&&!from&&!swap&&!['biryani','dosa','rice','paneer','chicken','dal','thali','salad','noodles','paratha','puri','vada','fish','mutton'].includes(query)&&regionFor(query).length){
        const regions=regionFor(query).join(', ')
        return {kind:'refuse',regional:{dish:query,city:profile.city},text:say(
          'I couldn’t find '+query+' in the orderable menu for '+profile.city+' with your current preferences and budget. It appears in our regional guide ('+regions+'). I can help you discover places serving it through Maps; check availability and ingredients with the restaurant. Your bag is unchanged.',
          profile.city+' mein tumhare current budget aur preferences ke hisaab se '+query+' orderable menu mein nahi mila. Ye '+regions+' ki regional guide mein hai. Maps par places explore kar sakte ho; restaurant se availability aur ingredients confirm kar lena. Cart nahi badla.',
          profile.city+' में आपके बजट और प्राथमिकताओं के अनुसार '+query+' ऑर्डर मेनू में नहीं मिला। यह '+regions+' की क्षेत्रीय गाइड में है। मैप पर जगहें देख सकते हैं; उपलब्धता और सामग्री रेस्टोरेंट से जाँचें। कार्ट नहीं बदला।')}
      }
      if(cuisine==='Desserts'&&!swap&&!from)return refuse('No dessert matches your diet, allergies and budget here. Your bag is unchanged. Would you like to browse other categories?')
      if(!from&&!swap&&!cart.items.length&&qty<=2&&query==='chicken biryani'){
        const other=await this.call('search_restaurants',{...options,query:'',cuisine:''})
        const ranked=other.dishes.sort((a,b)=>Number(/chicken|rice/i.test(b.name))-Number(/chicken|rice/i.test(a.name)))
        this.choices=ranked.filter((d,i)=>ranked.findIndex(o=>o.name===d.name)===i).slice(0,3).map(d=>({...d,suggestedQty:qty}))
        if(this.choices.length){
          const lines=this.choices.map((d,i)=>(i+1)+'. '+qty+' × '+d.name+' · ₹'+qty*d.price)
          return {kind:'clarify',text:'No exact match here. Your bag is unchanged. Other dishes within your limits: '+lines.join(' / ')+'. Choose a number to preview.',dishes:this.choices}
        }
      }
      if(qty>1) return ask('No matching portions within ₹'+cap+'. '+(qty>=5?'Orders over ₹2,000 need two confirmations. ':'')+'Try another dish or quantity?')
      return refuse(query?say('I couldn’t find '+query+' in '+profile.city+' within your current limits. Your bag is unchanged. Want to try a different dish or browse the regional guide?',profile.city+' mein '+query+' tumhare budget aur preferences ke andar nahi mila. Cart nahi badla. Koi aur dish try karein?','आपकी सीमाओं के अंदर '+profile.city+' में '+query+' नहीं मिला। कार्ट नहीं बदला। कोई और व्यंजन देखें?'):'No match within these limits. I kept your preferences unchanged. Try another dish or cuisine.')
    }
    if(/light/.test(t)) dishes.sort((a,b)=>Number(/salad|idli|khichdi/i.test(b.name))-Number(/salad|idli|khichdi/i.test(a.name)))
    if(affordable){
      // Price first, then rating. Avoid repeating a dish already in the bag.
      const fresh=dishes.filter(d=>!cart.items.some(i=>i.id===d.id))
      if(fresh.length)dishes=fresh
      dishes.sort((a,b)=>a.price-b.price||b.rating-a.rating||a.eta_minutes-b.eta_minutes)
      const seen=new Set()
      dishes=dishes.filter(d=>{
        const name=d.name.split(' (')[0]
        if(seen.has(name))return false
        seen.add(name)
        return true
      })
    }
    if(request||continuing||explicit.noOnionGarlic||prior.length>0&&(Number.isFinite(explicit.budget)||Number.isFinite(parsed.cap)||!!parsed.diet||parsed.avoid.length>0)||/^(show|find|suggest|browse|search|surprise)/.test(t)||(wantsOptions(t)||/\b(suggest|recommend|dikhao|batao)\b/.test(t))&&!/\b(order|add|mangwa)\b/.test(t)||proposal&& !/^(order|add|get me)/.test(t)){
      if(/surprise/.test(t))dishes=dishes.slice(0,12).sort(()=>Math.random()-.5)
      this.choices=dishes.slice(0,6).map(x=>({...x,suggestedQty:qty}))
      if(request&&!this.constraints.noOnionGarlic){
        const best=this.choices[0]
        const detail=best.name+' (₹'+best.price+', ★ '+best.rating+')'
        const where=cart.items.length?best.restaurant:profile.city
        const remaining=Math.min(available,this.constraints.cap-cart.total)
        return {dishes:this.choices,text:say(
          'I’d try '+detail+' in '+where+'. You have ₹'+remaining+' left. Which one looks good?',
          where+' mein meri pick hai '+detail+'. Tumhare budget mein ₹'+remaining+' bache hain. Kaunsa pasand aaya?',
          where+' में मेरी पसंद है '+detail+'। बजट में ₹'+remaining+' बचे हैं। कौन सा पसंद आया?')}
      }
      return {text:say('I found '+(query?'some '+query+' options':'some meals')+' in '+profile.city+' within your limits. Pick a card, or tell me “first one”, “cheaper” or “show more”.','Maine '+profile.city+' mein '+(query?query+' ke':'khane ke')+' options tumhare budget aur preferences ke andar dhoondhe hain. Koi card choose karo, ya bolo “pehla wala”, “aur sasta” ya “aur dikhao”.',profile.city+' में आपके बजट और प्राथमिकताओं के अनुसार विकल्प मिले हैं। कार्ड चुनें या कहें “पहला”, “और सस्ता” या “और दिखाओ”।')+(this.constraints.noOnionGarlic?say(' These dishes are Jain-labelled in the demo catalogue; confirm actual ingredients with the kitchen.',' Ye demo catalogue mein Jain-labelled hain; asli ingredients kitchen se confirm karna.',' ये डेमो कैटलॉग में जैन-लेबल वाले हैं; असली सामग्री रसोई से जाँचें।'):''),dishes:this.choices}
    }
    const pick=dishes[0]
    const menu=await this.call('get_menu',{restaurant_id:pick.restaurant_id})
    if(!menu.dishes.some(x=>x.id===pick.id)) return refuse('Menu changed. Try again.')
    await this.call('add_to_cart',{dish_id:pick.id,quantity:qty,...(swap?{mode:'swap',replace_id:target.id}:{})})
    return this.preview()
  }
}
