(() => {
 'use strict';
 const form=document.querySelector('#setup-form'),submit=document.querySelector('#setup-submit'),message=document.querySelector('#setup-message');
 const status=(s,error=false)=>{message.textContent=s;message.classList.toggle('error',error);};
 let busy=false;
 async function cancel(){
   if(busy)return;busy=true;
   try{await fetch('/api/logout',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:'{}'});}catch{}
   location.replace('/workspace/login.html');
 }
 document.querySelector('#cancel-setup').onclick=cancel;
 form.addEventListener('submit',async e=>{
   e.preventDefault();if(busy)return;
   if(form.elements.password.value!==form.elements.confirmPassword.value){status('Passwords do not match.',true);return;}
   busy=true;submit.disabled=true;status('Activating your secure account…');
   const d=Object.fromEntries(new FormData(form));
   try{
    const r=await fetch('/api/password/setup',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)});
    const j=await r.json().catch(()=>({}));
    if(!r.ok){if(r.status===401||r.status===409){status(j.error||'Your activation session expired. Return to sign-in.',true);submit.disabled=true;busy=false;return;}throw Error(j.error||'Unable to activate account. Try again.');}
    form.reset();location.replace('/workspace/');
   }catch(e){status(e.message,true);submit.disabled=false;busy=false;}
 });
})();
