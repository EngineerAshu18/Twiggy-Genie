const $=id=>document.getElementById(id)
const d=$('account')
let mode='login'
let member=false
const api=async(path,body)=>{const r=await fetch('/api/'+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',Authorization:'Bearer '+(localStorage.token||'')},body:JSON.stringify(body)});const data=await r.json();if(!r.ok)throw Error(typeof data.detail==='string'?data.detail:'Please check details and try again.');return data}
function launch(text=''){sessionStorage.setItem('twiggy.genie.prompt',text);sessionStorage.setItem('twiggy.voice.lang',$('language').value);location.href='/genie'}
$('prompt').onsubmit=e=>{e.preventDefault();launch($('ask').value.trim())}
document.querySelectorAll('[data-prompt]').forEach(b=>b.onclick=()=>launch(b.dataset.prompt))
$('language').value=localStorage.getItem('twiggy.voice.lang')||'en-IN'
$('language').onchange=()=>localStorage.setItem('twiggy.voice.lang',$('language').value)
$('mic').onclick=()=>{const R=window.SpeechRecognition||window.webkitSpeechRecognition;if(!R){$('feedback').textContent='Voice input is unavailable in this browser. Type your request instead.';return}const r=new R();r.lang=$('language').value;r.onresult=e=>{$('ask').value=e.results[0][0].transcript;$('feedback').textContent='Review your words, then ask Genie.'};r.onerror=()=>{$('feedback').textContent='Microphone unavailable. You can still type.'};try{r.start();$('feedback').textContent='Listening…'}catch{$('feedback').textContent='Unable to start microphone.'}}
function theme(){const mode=localStorage.getItem('genie.theme')||(localStorage.getItem('night')==='1'?'dark':'light'); const dark=mode==='dark'||(mode==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=dark?'dark':'light';$('theme').textContent=dark?'☀ Light':'☾ Dark';$('theme').setAttribute('aria-label',dark?'Switch to light theme':'Switch to dark theme')}
theme();$('theme').onclick=()=>{const dark=document.documentElement.dataset.theme!=='dark';localStorage.setItem('genie.theme',dark?'dark':'light');localStorage.setItem('night',dark?'1':'0');theme()};matchMedia('(prefers-color-scheme: dark)').addEventListener('change',theme)
function open(m){mode=m;$('accounttitle').textContent=m==='signup'?'Create your account':'Welcome back';$('submit').textContent=m==='signup'?'Create account':'Sign in';$('switch').textContent=m==='signup'?'Already registered? Sign in':'Create an account instead';$('pw').autocomplete=m==='signup'?'new-password':'current-password';$('error').textContent='';if(!d.open)d.showModal()}
$('sign').onclick=async()=>{if(!member)return open('login');try{await api('logout',{});delete localStorage.token;delete localStorage.member;location.reload()}catch(e){$('feedback').textContent=e.message}}
$('join').onclick=()=>member?launch():open('signup')
$('switch').onclick=()=>open(mode==='login'?'signup':'login')
$('close').onclick=()=>d.close()
$('auth').onsubmit=async e=>{e.preventDefault();$('submit').disabled=true;try{const result=await api(mode,Object.fromEntries(new FormData(e.target)));localStorage.token=result.token;localStorage.member='yes';launch($('ask').value.trim())}catch(e){$('error').textContent=e.message}finally{$('submit').disabled=false}}
if(localStorage.token&&localStorage.member)api('me').then(()=>{member=true;$('sign').textContent='Sign out';$('join').textContent='My Genie'}).catch(()=>{ $('feedback').textContent='Please sign in again if your session has expired.' })
fetch('/system/status',{cache:'no-store'}).then(r=>r.json()).then(x=>{$('provider').textContent=x.planner.configured?'AI configured · '+x.planner.provider:'Demo mode · offline planner';$('dot').className=x.planner.configured?'ready':''}).catch(()=>{$('provider').textContent='Service status unavailable'})
