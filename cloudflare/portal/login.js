(() => {
 'use strict';
 const form=document.querySelector('#login-form'),submit=document.querySelector('#submit'),message=document.querySelector('#message');
 let widget,token='',configured=false;
 function status(s,error=false){message.textContent=s;message.classList.toggle('error',error);}
 function reset(){token='';submit.disabled=true;if(widget!==undefined&&window.turnstile)window.turnstile.reset(widget);}
 async function init(){
  try{
   const r=await fetch('/api/login/config',{cache:'no-store'}),c=await r.json();
   if(!c.enabled){status('Dashboard sign-in is not yet configured. Contact the Stride administrator.',true);return;}
   if(!window.turnstile){status('Security check could not load. Refresh this page.',true);return;}
   configured=true;
   widget=window.turnstile.render('#challenge',{sitekey:c.sitekey,callback:t=>{token=t;submit.disabled=false;status('');},'expired-callback':()=>{token='';submit.disabled=true;status('Security check expired. Refresh or complete it again.');},'error-callback':()=>{token='';submit.disabled=true;status('Security check failed. Refresh to retry.',true);}});
   status('Complete the security check to sign in.');
  }catch{status('Unable to connect. Refresh to retry.',true);}
 }
 form.addEventListener('submit',async(e)=>{
  e.preventDefault();if(!configured||!token)return;
  submit.disabled=true;status('Signing in…');
  const d=Object.fromEntries(new FormData(form));d.turnstileToken=token;
  try{
   const r=await fetch('/api/login',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)}),j=await r.json();
   if(!r.ok)throw Error(j.error||'Unable to sign in.');
   form.elements.password.value='';form.elements.activationCode.value='';location.replace(j.requiresPasswordChange?'/workspace/set-password.html':'/workspace/');
  }catch(e){form.elements.password.value='';reset();status(e.message,true);}
 });
 init();
})();
