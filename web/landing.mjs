const $=id=>document.getElementById(id)
const d=$('account')
let mode='login'
let member=false
const api=async(path,body)=>{const r=await fetch('/api/'+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',Authorization:'Bearer '+(localStorage.token||'')},body:JSON.stringify(body)});const data=await r.json();if(!r.ok)throw Error(typeof data.detail==='string'?data.detail:'Please check details and try again.');return data}
function signedInDestination(text=''){if(sessionStorage.getItem('twiggy.profile.return')==='1'){sessionStorage.removeItem('twiggy.profile.return');location.assign('/profile')}else launch(text)}
function launch(text=''){sessionStorage.setItem('twiggy.genie.prompt',text);sessionStorage.setItem('twiggy.voice.lang',$('language').value);location.href='/genie'}
$('prompt').onsubmit=e=>{e.preventDefault();launch($('ask').value.trim())}
document.querySelectorAll('[data-prompt]').forEach(b=>b.onclick=()=>launch(b.dataset.prompt))
$('language').value=localStorage.getItem('twiggy.voice.lang')||'en-IN'
$('language').onchange=()=>localStorage.setItem('twiggy.voice.lang',$('language').value)
$('mic').onclick=()=>{const R=window.SpeechRecognition||window.webkitSpeechRecognition;if(!R){$('feedback').textContent='Voice input is unavailable in this browser. Type your request instead.';return}const r=new R();r.lang=$('language').value;r.onresult=e=>{$('ask').value=e.results[0][0].transcript;$('feedback').textContent='Review your words, then ask Genie.'};r.onerror=()=>{$('feedback').textContent='Microphone unavailable. You can still type.'};try{r.start();$('feedback').textContent='Listening…'}catch{$('feedback').textContent='Unable to start microphone.'}}
function theme(){const mode=localStorage.getItem('genie.theme')||(localStorage.getItem('night')==='1'?'dark':'light'); const dark=mode==='dark'||(mode==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=dark?'dark':'light';$('theme').textContent=dark?'☀ Light':'☾ Dark';$('theme').setAttribute('aria-label',dark?'Switch to light theme':'Switch to dark theme')}
theme();$('theme').onclick=()=>{const dark=document.documentElement.dataset.theme!=='dark';localStorage.setItem('genie.theme',dark?'dark':'light');localStorage.setItem('night',dark?'1':'0');theme()};matchMedia('(prefers-color-scheme: dark)').addEventListener('change',theme)
function open(m){mode=m;$('forgot').hidden=m!=='login';$('accounttitle').textContent=m==='signup'?'Create your account':'Welcome back';$('submit').textContent=m==='signup'?'Create account':'Sign in';$('switch').textContent=m==='signup'?'Already registered? Sign in':'Create an account instead';$('pw').autocomplete=m==='signup'?'new-password':'current-password';$('error').textContent='';if(!d.open)d.showModal()}
$('sign').onclick=()=>member?location.assign('/profile'):open('login')
$('join').onclick=()=>member?launch():open('signup')
$('switch').onclick=()=>open(mode==='login'?'signup':'login')
$('close').onclick=()=>d.close()
$('auth').onsubmit=async e=>{e.preventDefault();$('submit').disabled=true;try{const result=await api(mode,Object.fromEntries(new FormData(e.target)));localStorage.token=result.token;localStorage.member='yes';signedInDestination($('ask').value.trim())}catch(e){$('error').textContent=e.message}finally{$('submit').disabled=false}}
if(localStorage.token&&localStorage.member)api('account').then(()=>{member=true;$('sign').textContent='My Profile';$('join').textContent='My Genie'}).catch(()=>{ $('feedback').textContent='Please sign in again if your session has expired.' })
fetch('/system/status',{cache:'no-store'}).then(r=>r.json()).then(x=>{$('provider').textContent=x.planner.configured?'AI configured · '+x.planner.provider:'Demo mode · offline planner';$('dot').className=x.planner.configured?'ready':''}).catch(()=>{$('provider').textContent='Service status unavailable'})

// OAuth tokens are never passed through a URL. Only the app session is returned.
async function googleStatus(){
  const button=$('googleSignIn')
  let enabled=false
  try{
    const response=await fetch('/auth/config',{cache:'no-store'})
    enabled=response.ok&&(await response.json()).google===true
  }catch{}
  $('googleOptions').hidden=false
  button.disabled=!enabled
  if(!enabled)button.append(' (unavailable)')
}
googleStatus()
$('googleSignIn').onclick=()=>{$('googleSignIn').disabled=true;location.href='/auth/google'}
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
if(new URLSearchParams(location.search).get('signin')==='1'){sessionStorage.setItem('twiggy.profile.return','1');open('login')}
const oauthStatus=new URLSearchParams(location.search).get('oauth')
if(oauthStatus){
  history.replaceState(null,'',location.pathname)
  if(oauthStatus==='ready'){
    fetch('/auth/session',{method:'POST',cache:'no-store'}).then(async r=>{if(!r.ok)throw Error('Google sign-in expired. Please try again.');return r.json()}).then(x=>{localStorage.token=x.token;localStorage.member='yes';signedInDestination()}).catch(e=>{open('login');$('error').textContent=e.message})
  }else{open('login');$('error').textContent=oauthStatus==='existing'?'That email already has a password account. Sign in using your original password.':'Google sign-in was not completed. Please try again.'}
}

let resetToken=''
function recover(token=''){
  resetToken=token
  d.close()
  $('recoverForm').reset()
  $('emailRow').hidden=$('recoverEmail').disabled=!!token
  $('recoverEmail').value=$('auth').elements.email.value
  $('newFields').hidden=$('newPass').disabled=$('repeatPass').disabled=!token
  $('recoverSubmit').textContent=token?'Save new password':'Send reset link'
  $('recoverStatus').textContent=token?'Use at least 8 characters.':'If you registered through Google, use Continue with Google.'
  $('recovery').showModal()
}
$('forgot').onclick=()=>recover()
$('exitRecovery').onclick=()=>$('recovery').close()
$('backLogin').onclick=()=>{$('recovery').close();open('login')}
$('recovery').onclose=()=>{resetToken='';$('recoverForm').reset()}
$('recoverForm').onsubmit=async event=>{
  event.preventDefault()
  const token=resetToken, password=$('newPass').value
  if(token&&password!==$('repeatPass').value){$('recoverStatus').textContent='Passwords do not match.';return}
  $('recoverSubmit').disabled=true
  try{
    const r=await fetch(token?'/auth/reset':'/auth/forgot',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify(token?{token,password}:{email:$('recoverEmail').value.trim()})})
    const data=await r.json()
    if(!r.ok)throw Error(typeof data.detail==='string'?data.detail:'Please check your details.')
    if(token){
      $('recovery').close()
      $('pw').value=''
      open('login')
      $('error').textContent='Password changed. Sign in with your new password.'
    }else $('recoverStatus').textContent='If a password account exists, check your inbox and spam folder for a link valid for 15 minutes.'
  }catch(err){$('recoverStatus').textContent=err.message}
  finally{$('recoverSubmit').disabled=false}
}
if(location.hash.startsWith('#reset=')){
  const value=location.hash.slice(7)
  history.replaceState(null,'','/')
  recover(value)
}else if(new URLSearchParams(location.search).get('forgot')==='1')recover()
