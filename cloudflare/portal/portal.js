(() => {
'use strict';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const displayDate=s=>{if(!s)return '—';const d=new Date(s.length===10?s+'T12:00:00+08:00':s);return Number.isNaN(d.getTime())?s:new Intl.DateTimeFormat('en-PH',{dateStyle:'medium',timeZone:'Asia/Manila'}).format(d);};
const dateISO=d=>new Intl.DateTimeFormat('sv-SE',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Asia/Manila'}).format(d);
let model={leads:[],tasks:[],owners:[],statuses:[],taskKinds:[],identity:{}}, editing=null, ready=false;
const today=()=>dateISO(new Date()), week=()=>dateISO(new Date(Date.now()+7*86400000));
const active=t=>t.status!=='Done';
const late=t=>active(t)&&t.due_date<today();
const soon=t=>active(t)&&t.due_date>=today()&&t.due_date<=week();
const leadFor=id=>model.leads.find(l=>l.id===id);
const empty=(s)=>'<div class="empty">'+E(s)+'</div>';
const badge=(s,cl='')=>'<span class="badge '+cl+'">'+E(s)+'</span>';
const setMsg=(text,err=false,inside=false)=>{const n=$(inside?'#editor-message':'#message');n.textContent=text;n.classList.toggle('error',err);};
async function api(path,method='GET',data){
 const r=await fetch(path,{method,credentials:'same-origin',headers:{Accept:'application/json',...(data===undefined?{}:{'Content-Type':'application/json'})},...(data===undefined?{}:{body:JSON.stringify(data)})});
 if(r.status===401)throw new Error('Your session has expired. Refresh and sign in again.');
 const j=await r.json().catch(()=>({}));if(!r.ok)throw Error(j.error||'The request could not be completed.');return j;
}
const opt=(list,val,first)=> (first!==undefined?'<option value="">'+E(first)+'</option>':'')+list.map(x=>'<option'+(x===val?' selected':'')+'>'+E(x)+'</option>').join('');
function selectedOptions(el,list,value,first){el.innerHTML=opt(list,value,first);}
function show(view){
 $$('.view').forEach(n=>n.hidden=n.id!==view);$$('.nav').forEach(n=>n.classList.toggle('active',n.dataset.view===view));
 $('#view-title').textContent={overview:'Overview',leads:'Inquiries & clients',tasks:'Deliverables & reminders'}[view];
 if(view==='leads')renderLeads();if(view==='tasks')renderTasks();
}
function renderOverview(){
 const newCount=model.leads.filter(x=>x.status==='New').length, clients=model.leads.filter(x=>x.status==='Active client').length;
 const due=model.tasks.filter(soon).length, overdue=model.tasks.filter(late).length;
 $('#metrics').innerHTML=[[newCount,'New inquiries',''],[clients,'Active clients',''],[due,'Due in next 7 days',''],[overdue,'Overdue tasks','alert']].map(([n,label,cl])=>'<div class="metric '+cl+'"><p>'+label+'</p><strong>'+n+'</strong></div>').join('');
 const pending=model.tasks.filter(t=>late(t)||soon(t)).slice(0,8);
 $('#upcoming').innerHTML=pending.length?pending.map(t=>'<div class="event"><div><b>'+E(t.title)+'</b><small>'+E(leadFor(t.lead_id)?.business||'Internal')+' · '+E(t.owner)+' · '+E(displayDate(t.due_date))+'</small>'+badge(late(t)?'Overdue':(t.due_date===today()?'Due today':t.kind),late(t)?'late':'')+'</div><button class="button secondary" data-task="'+E(t.id)+'">Details</button></div>').join(''):empty('No upcoming or overdue tasks. Add a reminder or deliverable to get started.');
 const max=Math.max(1,...model.statuses.map(s=>model.leads.filter(l=>l.status===s).length));
 $('#pipeline').innerHTML=model.statuses.map(s=>{const n=model.leads.filter(l=>l.status===s).length;return '<div class="pipeline-row"><span>'+E(s)+'</span><progress value="'+n+'" max="'+max+'" aria-label="'+E(s)+'"></progress><span>'+n+'</span></div>';}).join('');
 $('#recent').innerHTML=leadTable(model.leads.slice(0,5),true);
}
function leadTable(rows,recent=false){
 if(!rows.length)return empty('No inquiries found. Website submissions will appear here; you can also add a contact manually.');
 return '<table><thead><tr><th>Business / Contact</th><th>Phone / email</th><th>Program</th><th>Stage</th><th>Owner</th><th>Received</th><th></th></tr></thead><tbody>'+rows.map(l=>'<tr><td><b>'+E(l.business)+'</b><small>'+E(l.contact)+' · '+E(l.source)+'</small></td><td>'+E(l.phone)+'<small>'+E(l.email)+'</small></td><td>'+E(l.program||'Not specified')+'</td><td>'+badge(l.status,l.status==='New'?'new':'')+'</td><td>'+E(l.owner)+'</td><td>'+E(displayDate(l.created_at))+'</td><td><button class="button secondary" data-lead="'+E(l.id)+'">Details</button></td></tr>').join('')+'</tbody></table>';
}
function renderLeads(){
 const q=$('#lead-search').value.toLowerCase(),s=$('#lead-stage').value,o=$('#lead-owner').value;
 const rows=model.leads.filter(l=>(!q||[l.business,l.contact,l.phone,l.email,l.program].join(' ').toLowerCase().includes(q))&&(!s||l.status===s)&&(!o||l.owner===o));
 $('#lead-table').innerHTML=leadTable(rows);
}
function renderTasks(){
 const q=$('#task-search').value.toLowerCase(),f=$('#task-filter').value,o=$('#task-owner').value;
 const rows=model.tasks.filter(t=>(!q||[t.title,t.kind,leadFor(t.lead_id)?.business||'Internal'].join(' ').toLowerCase().includes(q))&&(!o||t.owner===o)&&(!f||(f==='overdue'&&late(t))||(f==='today'&&active(t)&&t.due_date===today())||(f==='week'&&soon(t))||(f==='open'&&active(t))||(f==='done'&&!active(t))));
 $('#task-table').innerHTML=rows.length?'<table><thead><tr><th>Task</th><th>Business</th><th>Due date</th><th>Owner</th><th>Status</th><th></th></tr></thead><tbody>'+rows.map(t=>'<tr><td><b>'+E(t.title)+'</b><small>'+E(t.kind)+'</small></td><td>'+E(leadFor(t.lead_id)?.business||'Internal')+'</td><td>'+E(displayDate(t.due_date))+(late(t)?'<small>'+badge('Overdue','late')+'</small>':active(t)&&t.due_date===today()?'<small>'+badge('Due today')+'</small>':'')+'</td><td>'+E(t.owner)+'</td><td>'+badge(t.status,t.status==='Done'?'done':'')+'</td><td><button class="button secondary" data-task="'+E(t.id)+'">Details</button></td></tr>').join('')+'</tbody></table>':empty('No matching tasks. Create a reminder, follow-up or deliverable.');
}
async function load(){
 try{
  const prev=['#lead-stage','#lead-owner','#task-owner'].map(s=>$(s).value);
  model=await api('/api/team/bootstrap');ready=true;
  $('#identity').textContent=model.identity.name+' · '+(model.identity.username||model.identity.email);
  selectedOptions($('#lead-stage'),model.statuses,prev[0],'All stages');
  selectedOptions($('#lead-owner'),['Unassigned',...model.owners],prev[1],'All owners');
  selectedOptions($('#task-owner'),model.owners,prev[2],'All owners');
  renderOverview();renderLeads();renderTasks();setMsg('Workspace synced · '+new Date().toLocaleTimeString('en-PH',{timeZone:'Asia/Manila',hour:'numeric',minute:'2-digit'}));
 }catch(e){setMsg(e.message,true);}
}
function field(label,name,val,{type='text',full=false,items=null,max=180,required=false,placeholder='',optionsHtml=null}={}){
 let html=items||optionsHtml!==null?'<select name="'+name+'" '+(required?'required':'')+'>'+(optionsHtml??opt(items,val))+'</select>':type==='textarea'?'<textarea name="'+name+'" rows="4" maxlength="'+max+'" '+(required?'required':'')+'>'+E(val)+'</textarea>':'<input name="'+name+'" type="'+type+'" value="'+E(val)+'" maxlength="'+max+'" placeholder="'+E(placeholder)+'" '+(required?'required':'')+'>';
 return '<label class="field '+(full?'full':'')+'">'+E(label)+html+'</label>';
}
function openEditor(kind,key=null,linked=null){
 if(!ready){setMsg('Wait for your secure workspace to connect.',true);return;}
 const l=key?(kind==='lead'?leadFor(key):model.tasks.find(t=>t.id===key)):null;if(key&&!l)return;
 editing={kind,key};$('#editor-title').textContent=(key?'Edit ':'New ')+(kind==='lead'?'inquiry':'task');
 $('#delete-record').hidden=!key;$('#editor-message').textContent='';
 let controls='';
 if(kind==='lead'){
   const d=l||{business:'',contact:'',email:'',phone:'',program:'',description:'',request:'',status:'New',owner:'Unassigned',notes:''};
   if(l)controls='<p class="subinfo">Received '+E(displayDate(l.created_at))+' · '+E(l.source)+' · Reference '+E(l.id.slice(0,8).toUpperCase())+'</p>';
   controls+='<div class="edit-grid">'+field('Business name *','business',d.business,{max:140,required:true})+field('Contact name *','contact',d.contact,{max:100,required:true})+field('Email *','email',d.email,{type:'email',required:true})+field('Phone / WhatsApp *','phone',d.phone,{type:'tel',max:45,required:true})+field('Program','program',d.program,{max:100,full:true})+field('Stage','status',d.status,{items:model.statuses})+field('Owner','owner',d.owner,{items:['Unassigned',...model.owners]})+field('Business description *','description',d.description,{type:'textarea',full:true,max:1800,required:true})+field('Requested work *','request',d.request,{type:'textarea',full:true,max:1800,required:true})+field('Internal notes','notes',d.notes,{type:'textarea',full:true,max:3000})+'</div>';
   if(l){controls+='<div class="task-links"><b>Linked tasks</b><div>'+model.tasks.filter(t=>t.lead_id===l.id).map(t=>'<button type="button" class="button secondary" data-task="'+E(t.id)+'">'+E(t.title)+'</button>').join('')+'</div><button type="button" class="button secondary" data-new-task="'+E(l.id)+'">Add linked task</button></div>';}
 }else{
   const d=l||{title:'',lead_id:linked||'',kind:'Deliverable',due_date:today(),owner:model.owners.includes(model.identity.name)?model.identity.name:model.owners[0],status:'Open',notes:''};
   const businesses='<option value="">Internal / no business</option>'+model.leads.map(b=>'<option value="'+E(b.id)+'"'+(b.id===d.lead_id?' selected':'')+'>'+E(b.business)+'</option>').join('');
   controls='<div class="edit-grid">'+field('Task title *','title',d.title,{full:true,required:true})+field('Business','lead_id','',{full:true,optionsHtml:businesses})+field('Type','kind',d.kind,{items:model.taskKinds})+field('Due date *','due_date',d.due_date,{type:'date',required:true})+field('Owner','owner',d.owner,{items:model.owners})+field('Status','status',d.status,{items:['Open','In progress','Done']})+field('Notes','notes',d.notes,{type:'textarea',full:true,max:2400})+'</div>';
 }
 $('#fields').innerHTML=controls;
 if(!$('#editor').open)$('#editor').showModal();
}
document.addEventListener('click',e=>{
 const n=e.target.closest('button');if(!n)return;
 if(n.dataset.view)show(n.dataset.view);if(n.dataset.go)show(n.dataset.go);
 if(n.dataset.lead)openEditor('lead',n.dataset.lead);if(n.dataset.task)openEditor('task',n.dataset.task);
 if(n.dataset.newTask)openEditor('task',null,n.dataset.newTask);
});
$('#create-lead').onclick=$('#lead-add').onclick=()=>openEditor('lead');
$('#task-add').onclick=()=>openEditor('task');$('#refresh').onclick=load;
$('#logout').onclick=async()=>{if(model.identity.mode==='access'){location.href='/cdn-cgi/access/logout';return;}try{await api('/api/logout','POST',{});location.replace('/workspace/login.html');}catch(e){setMsg(e.message,true);}};
$('#close').onclick=$('#cancel').onclick=()=>$('#editor').close();
for(const s of ['#lead-search','#lead-stage','#lead-owner'])$(s).addEventListener('input',renderLeads);
for(const s of ['#task-search','#task-filter','#task-owner'])$(s).addEventListener('input',renderTasks);
$('#edit-form').onsubmit=async e=>{
 e.preventDefault();const target=editing;if(!target)return;
 const d=Object.fromEntries(new FormData(e.currentTarget));const base='/api/team/'+(target.kind==='lead'?'leads':'tasks');
 $('#save').disabled=true;$('#delete-record').disabled=true;setMsg('Saving…',false,true);
 try{await api(base+(target.key?'/'+target.key:''),target.key?'PATCH':'POST',d);$('#editor').close();await load();setMsg('Saved to your shared workspace.');}catch(e){setMsg(e.message,true,true);}finally{$('#save').disabled=false;$('#delete-record').disabled=false;}
};
$('#delete-record').onclick=async()=>{
 const target=editing;if(!target?.key)return;
 const msg=target.kind==='lead'?'Permanently delete this inquiry and all its linked tasks? This cannot be undone.':'Permanently delete this task? This cannot be undone.';
 if(!window.confirm(msg))return;
 $('#save').disabled=true;$('#delete-record').disabled=true;
 try{await api('/api/team/'+(target.kind==='lead'?'leads':'tasks')+'/'+target.key,'DELETE');$('#editor').close();await load();setMsg('Record deleted.');}catch(e){setMsg(e.message,true,true);}finally{$('#save').disabled=false;$('#delete-record').disabled=false;}
};
$('#date').textContent=new Intl.DateTimeFormat('en-PH',{weekday:'long',month:'long',day:'numeric',year:'numeric',timeZone:'Asia/Manila'}).format(new Date());
load();
})();
