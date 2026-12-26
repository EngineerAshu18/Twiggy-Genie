const assert=require('node:assert')
class El{
 constructor(){this.children=[];this.style={setProperty(){}};this.classList={toggle(){}};this.value=''}
 append(x){this.children.push(x);this.firstChild=this.children[0]}
 prepend(x){this.children.unshift(x)}
 add(x){this.append(x)}
 setAttribute(){}
 replaceChildren(){this.children=[]}
 showModal(){this.open=true}
 scrollIntoView(){}
}
const elements={}
global.document={getElementById:id=>elements[id]??=new El(),createElement:()=>new El()}
global.window={matchMedia:()=>({matches:false}),navigator:{}};document.documentElement=new El()
global.Option=El
global.localStorage={}
eval(require('fs').readFileSync('web/india.html','utf8').split('<script>')[1].split('</script>')[0]+`
console.log(matches.length);assert.equal(matches.length,478)
n=600;render();assert.equal($('grid').children.length,478)
$('grid').children[0].children[0].onclick()
$('grid').children[0].children[2].onclick();assert.equal(likes.size,1)
$('shops').onclick();console.log(matches.length)
for(let row of matches){let el=new El();link(el,row);assert(new URL(el.firstChild.href).searchParams.get('query').includes(row[1]))}
q.value='पटना';refresh();assert(matches.length>0);console.log(matches.map(row=>row[3][0]))
$('reset').onclick();$('food').onclick();q.value='litti';refresh();assert(matches.length)
$("saved").onclick();assert.equal(matches.length,1);assert(!$("passport").hidden);$("reset").onclick();q.value="Basant Vihar";searchNow();assert.equal(mode,1);assert(matches.length);assert.equal(recent[0],q.value)
$("theme").onclick();assert.equal(localStorage.night,"1");for(let l of langs){$("lang").value=l;$("lang").onchange();assert.equal(document.documentElement.lang,l)}
window.navigator.geolocation={getCurrentPosition:fn=>fn({coords:{latitude:25.61,longitude:85.13}})};$("locate").onclick();assert.equal(city.value,"Patna");assert(!$("picks").hidden)
window.SpeechRecognition=class{start(){this.onresult({results:[[{transcript:"पटना"}]]})}};$("mic").onclick();assert.equal(q.value,"पटना");assert(matches.length)
const picksTest=offlineCompare({city:"Delhi",people:2,budget:500,sort:"eta",veg:true,q:""});assert(picksTest.length);assert(picksTest.every((x,i)=>x.veg&&x.total<=500&&(!i||x.eta>=picksTest[i-1].eta)))
`)
