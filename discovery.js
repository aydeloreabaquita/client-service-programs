(() => {
  if(location.hostname.endsWith('.github.io') && !new URLSearchParams(location.search).has('direct')){
    location.replace('https://stride-virtual-support.stridevirtualsupport.workers.dev/discovery.html'+location.search+location.hash);
    return;
  }
  const form=document.querySelector('#discovery-form'), status=document.querySelector('#form-status'), actions=document.querySelector('#send-actions');
  if(!form) return;
  const requested=new URLSearchParams(location.search).get('program');
  const selection=({'Smart Spreadsheet':'Smart Spreadsheet & Website','Website & Lead Workflow':'Website & Order Tracking'})[requested]||requested;
  if(selection && [...form.elements.program.options].some(o=>o.value===selection)) form.elements.program.value=selection;
  let mode='direct', sitekey='', widget=null, token='';
  const say=(message,error=false)=>{status.textContent=message;status.dataset.error=String(error);};
  const data=()=>Object.fromEntries(new FormData(form).entries());
  function message(d){return ['Hello Stride Virtual Support, I would like to request a discovery call.','','Business: '+d.business,'Contact: '+d.contact,'Email: '+d.email,'Phone / WhatsApp: '+d.phone,'Program: '+(d.program||'Not sure yet'),'','About my business:',d.description,'','What I need help with:',d.request].join('\n');}
  function renderDirect(){mode='direct';actions.innerHTML='<button type="submit" class="button primary" name="channel" value="email">Prepare Email</button><button type="submit" class="button outline" name="channel" value="whatsapp">Prepare WhatsApp Message</button>';say('Complete the form, then send the prepared message through your email or WhatsApp app.');}
  async function activate(){
    if(location.hostname.endsWith('.github.io') || location.protocol==='file:') return;
    try{
      const r=await fetch('/api/config',{headers:{Accept:'application/json'},cache:'no-store'});if(!r.ok)return;
      const config=await r.json();if(!config.accepting||!config.sitekey)return;
      sitekey=config.sitekey;
      const script=document.createElement('script');script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';script.async=true;
      script.onload=()=>{
        if(!window.turnstile){renderDirect();return;}
        mode='portal';actions.innerHTML='<button type="submit" class="button primary">Send Discovery Request</button><button type="button" class="button outline" id="direct-fallback">Use email / WhatsApp instead</button>';
        document.querySelector('#direct-fallback').onclick=()=>{if(widget!==null)turnstile.remove(widget);renderDirect();};
        widget=turnstile.render('#turnstile-box',{sitekey,callback:t=>{token=t;},'expired-callback':()=>{token='';},'error-callback':()=>{token='';say('Verification could not load. Try again or use email / WhatsApp instead.',true);}});
        say('Your inquiry will be sent directly to Stride’s private team tracker.');
      };script.onerror=renderDirect;document.head.append(script);
    }catch{renderDirect();}
  }
  form.addEventListener('submit',async e=>{
    e.preventDefault();if(!form.reportValidity())return;
    const d=data();if(d.website)return;
    if(mode!=='portal'){
      const msg=message(d), subject='Discovery call request — '+d.business;
      say('Your message is prepared. Please press Send in the email or WhatsApp app to complete your inquiry. Nothing has been submitted to the website yet.');
      if(e.submitter?.value==='whatsapp'){
        const a=document.createElement('a');a.href='https://wa.me/639935751124?text='+encodeURIComponent(msg);a.target='_blank';a.rel='noopener noreferrer';a.click();
      }else location.href='mailto:stridevirtualsupport@gmail.com?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(msg);
      return;
    }
    if(!token){say('Please complete the security verification first.',true);return;}
    const buttons=[...actions.querySelectorAll('button')];buttons.forEach(b=>b.disabled=true);say('Sending your discovery request…');
    try{
      const r=await fetch('/api/inquiries',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...d,turnstileToken:token})});
      const result=await r.json().catch(()=>({}));if(!r.ok)throw Error(result.error||'Could not send your request. Please try again or use email / WhatsApp.');
      form.reset();say('Thank you! Your request was received. Reference: '+result.reference+'. Our team will contact you using the details you provided.');
    }catch(e){say(e.message,true);}finally{buttons.forEach(b=>b.disabled=false);token='';if(widget!==null)turnstile.reset(widget);}
  });
  activate();
})();
