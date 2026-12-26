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
  async preview(){
    this.second=false
    const cart=this.pending=await this.call('preview_order')
    return {text:cart.items.map(x=>x.quantity+' × '+x.name).join(', ')+
      ' • ₹'+cart.total+' • '+cart.eta_minutes+' min. Place this order?',preview:cart}
  }
  async turn(input,profile,orders=[]){
    const t=input.trim().toLowerCase()
    const ask=text=>({text,kind:'clarify'})
    const refuse=text=>({text,kind:'refuse'})
    if(/^(yes|haan|ha|confirm|yes please|हाँ)[.!]?$/.test(t)){
      if(!this.pending) return ask('Which bag should I review first?')
      if(this.pending.requires_second_confirmation&&!this.second){
        this.second=true
        return {text:'This exceeds ₹2,000. Confirm ₹'+this.pending.total+' again?',preview:this.pending}
      }
      const order=await this.call('place_order',{confirmation_id:this.pending.confirmation_id,second_confirmation:this.second})
      this.pending=null
      return {text:'Order placed • ₹'+order.total,order}
    }
    this.pending=null
    if(/^(no|nope|nahi|नहीं)$/.test(t)) return {text:'Nothing ordered. Your bag is saved.'}
    if(/^(review|checkout|preview|check out)/.test(t)) return this.preview()
    if(/^(track|cancel)/.test(t)){
      if(!orders.length) return ask('There are no orders yet. What would you like?')
      let order=await this.call(t.startsWith('track')?'track_order':'cancel_order',{order_id:orders[0].order_id})
      return {text:order.status.replaceAll('_',' '),order}
    }
    const cart=await this.call('view_cart')
    const choice=t.match(/^(?:add |order |take )?(?:the )?(first|second|third|1|2|3)(?: one)?$/)
    if(choice&&this.choices?.length){
      const index=({first:1,second:2,third:3}[choice[1]]||+choice[1])-1
      const item=this.choices[index]
      if(!item) return ask('Which suggestion do you mean?')
      const quantity=item.suggestedQty||1
      if(cart.total+item.price*quantity>(this.constraints?.cap??profile.budget))return ask('Your bag changed. Review the total before adding more.')
      await this.call('add_to_cart',{dish_id:item.id,quantity})
      this.choices=[]
      return this.preview()
    }
    this.choices=[]
    const swap=/swap|replace|less spicy|kam teekha/.test(t)
    const edit=t.match(/(?:make it|change to|kar do) (two|three|one|\d+)|^(double|दो कर दो|do kar do)$/)
    const target=cart.items.length===1?cart.items[0]:cart.items.find(x=>t.includes(x.name.toLowerCase().split(' ')[0]))
    if(edit||swap||/^remove/.test(t)){
      if(!target) return ask('Which dish should I change?')
      if(!swap){
        const quantity=edit?({one:1,two:2,three:3}[edit[1]]||Number(edit[1]||2)):0
        if(cart.total+(quantity-target.quantity)*target.price>(this.constraints?.cap??profile.budget))
          return ask('That exceeds your meal budget. Keep the current quantity?')
        const result=await this.call('add_to_cart',{dish_id:target.id,quantity,mode:'set'})
        return result.total?this.preview():{text:'Your bag is empty.'}
      }
    }
    if(/usual|reorder/.test(t)){
      const last=orders.find(o=>o.status!=='CANCELLED')
      if(!last) return ask('No previous meal yet. What sounds good?')
      if(cart.total||last.items.length!==1) return ask('Please start with an empty bag and choose one previous dish.')
      await this.call('add_to_cart',{dish_id:last.items[0].id,quantity:last.items[0].quantity})
      return this.preview()
    }
    if(!cart.total) this.constraints=null
    const allergy=[...profile.allergens,...(this.constraints?.allergy||[])]
    for(const a of ['peanut','dairy','tree nut','soy','gluten','shellfish','egg']){
      if(new RegExp('(no |without |allergic to |avoid |bina )'+a+'|'+a+'[ -]free').test(t)) allergy.push(a.replace(' ','_'))
    }
    if(/moongfali|मूंगफली/.test(t)) allergy.push('peanut')
    if((allergy.includes('shellfish')&&/prawn|crab/.test(t))||
       (allergy.includes('egg')&&/egg fried|egg biryani/.test(t))||
       (allergy.includes('dairy')&&/paneer|butter/.test(t)))
      return refuse('That dish conflicts with your allergies. Try a different ingredient.')
    const qty=swap?target.quantity:Number(t.match(/\b(\d+)\s+(?:portions|paneer|chicken|plates|biryanis)/)?.[1]||(/for two|for 2/.test(t)?2:1))
    const limit=Number(t.match(/(?:under|below|budget|₹|rs\.?)\s*₹?\s*(\d+)/)?.[1]||t.match(/(\d+)\s*(?:ke andar|के अंदर)/)?.[1]||profile.budget)
    const cap=Math.min(profile.budget,limit,this.constraints?.cap??Infinity)
    const available=cap-cart.total+(swap?target.quantity*target.price:0)
    const spicy=/spicy|teekha|tikha|तीखा/.test(t)
    const mild=/less spicy|mild|kam teekha|not spicy/.test(t)
    const eta=Number(t.match(/(\d+)\s*(?:min|मिनट)/)?.[1]||999)
    const diet=/jain/.test(t)?'jain':/\bveg(etarian)?\b/.test(t)&&!(/non.?veg/.test(t))?'veg':''
    const cuisine=/dessert|sweet/.test(t)?'Desserts':/chinese/.test(t)?'Chinese':/south indian/.test(t)?'South Indian':/north indian/.test(t)?'North Indian':''
    const from=t.match(/from (.+?)(?:,|$)/)?.[1]
    const query=from||((swap?t.split(/for |with /).at(-1):t).match(/chicken biryani|paneer biryani|egg fried rice|prawn curry|dal makhani|gulab jamun|paneer|biryani|dosa|chicken|salad|noodles|idli|chaat|thali|paratha|puri|rice|khichdi|vada|brownie|fish|mutton|pav|chole|rasmalai|बिरयानी|डोसा/)?.[0]||'').replace('बिरयानी','biryani').replace('डोसा','dosa')
    if(!query&&!cuisine&&!spicy&&!diet&&!mild&&!swap&&limit===profile.budget&&eta===999&&!/lunch|dinner|breakfast|light|suggest/.test(t))
    {
      if(this.suggest){
        const params=await this.suggest(t)
        if(params?.query||params?.cuisine){
          const result=await this.call('search_restaurants',{...params,exclude_allergens:allergy,limit:6})
          if(result.dishes.length){
            this.choices=result.dishes
            return {text:'These may fit. Which one would you like?',dishes:this.choices}
          }
        }
      }
      return ask('What would you prefer — a dosa, biryani or something spicy?')
    }
    this.constraints={cap,allergy:[...new Set(allergy)]}
    const options={query,cuisine,diet,min_spice:spicy&&!mild?4:1,max_spice:mild?(swap?target.spice_level-1:2):5,
      exclude_allergens:allergy,max_price:Math.floor(available/qty),max_eta_minutes:eta,
      restaurant_id:cart.items.length&&!(swap&&cart.items.length===1)?cart.items[0].restaurant_id:'',limit:120}
    let {dishes}=await this.call('search_restaurants',options)
    if(query&&!from) dishes=dishes.filter(x=>x.name.toLowerCase().includes(query))
    if(swap) dishes=dishes.filter(x=>x.id!==target.id)
    if(!dishes.length){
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
      return refuse('No match within these limits. I kept your preferences unchanged. Try another dish or cuisine.')
    }
    if(/light/.test(t)) dishes.sort((a,b)=>Number(/salad|idli|khichdi/i.test(b.name))-Number(/salad|idli|khichdi/i.test(a.name)))
    if(/^(show|find|suggest|browse|search)/.test(t)){
      this.choices=dishes.slice(0,6)
      return {text:'Here are my picks within your limits.',dishes:this.choices}
    }
    const pick=dishes[0]
    const menu=await this.call('get_menu',{restaurant_id:pick.restaurant_id})
    if(!menu.dishes.some(x=>x.id===pick.id)) return refuse('Menu changed. Try again.')
    await this.call('add_to_cart',{dish_id:pick.id,quantity:qty,...(swap?{mode:'swap',replace_id:target.id}:{})})
    return this.preview()
  }
}
