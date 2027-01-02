(() => {
'use strict';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const displayDate=s=>{if(!s)return '—';const d=new Date(s.length===10?s+'T12:00:00+08:00':s);return Number.isNaN(d.getTime())?s:new Intl.DateTimeFormat('en-PH',{dateStyle:'medium',timeZone:'Asia/Manila'}).format(d);};
const dateISO=d=>new Intl.DateTimeFormat('sv-SE',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Asia/Manila'}).format(d);
let model={leads:[],tasks:[],owners:[],statuses:[],taskKinds:[],identity:{},programs:[],plans:[]}, editing=null, ready=false;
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
 $('#view-title').textContent={overview:'Overview',leads:'Inquiries & clients',tasks:'Deliverables & reminders',plans:'Client delivery plans'}[view];
 if(view==='leads')renderLeads();if(view==='tasks')renderTasks();if(view==='plans')renderPlans();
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
 const planCount=model.plans?.length||0,pendingPlans=model.leads.filter(l=>l.status==='Active client'&&!model.plans.some(p=>p.lead_id===l.id)).length;
 $('#plan-summary').textContent=planCount+' scheduled client '+(planCount===1?'plan':'plans')+' · '+pendingPlans+' active '+(pendingPlans===1?'client needs':'clients need')+' a plan';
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
 const q=$('#task-search').value.toLowerCase(),f=$('#task-filter').value,o=$('#task-owner').value,c=$('#task-client').value;
 const rows=model.tasks.filter(t=>(!c||(c==='internal'?!t.lead_id:t.lead_id===c))&&(!q||[t.title,t.kind,leadFor(t.lead_id)?.business||'Internal'].join(' ').toLowerCase().includes(q))&&(!o||t.owner===o)&&(!f||(f==='overdue'&&late(t))||(f==='today'&&active(t)&&t.due_date===today())||(f==='week'&&soon(t))||(f==='open'&&active(t))||(f==='done'&&!active(t))));
 $('#task-table').innerHTML=rows.length?'<table><thead><tr><th>Task</th><th>Business</th><th>Due date</th><th>Owner</th><th>Status</th><th></th></tr></thead><tbody>'+rows.map(t=>'<tr><td><b>'+E(t.title)+'</b><small>'+E(t.kind)+'</small></td><td>'+E(leadFor(t.lead_id)?.business||'Internal')+'</td><td>'+E(displayDate(t.due_date))+(late(t)?'<small>'+badge('Overdue','late')+'</small>':active(t)&&t.due_date===today()?'<small>'+badge('Due today')+'</small>':'')+'</td><td>'+E(t.owner)+'</td><td>'+badge(t.status,t.status==='Done'?'done':'')+'</td><td><button class="button secondary" data-task="'+E(t.id)+'">Details</button></td></tr>').join('')+'</tbody></table>':empty('No matching tasks. Create a reminder, follow-up or deliverable.');
}
async function load(){
 try{
  const prev=['#lead-stage','#lead-owner','#task-owner','#plan-client-filter','#task-client'].map(s=>$(s).value);
  model=await api('/api/team/bootstrap');ready=true;
  $('#identity').textContent=model.identity.name+' · '+(model.identity.username||model.identity.email);
  selectedOptions($('#lead-stage'),model.statuses,prev[0],'All stages');
  selectedOptions($('#lead-owner'),['Unassigned',...model.owners],prev[1],'All owners');
  selectedOptions($('#task-owner'),model.owners,prev[2],'All owners');
  $('#plan-client-filter').innerHTML=clientOptions(prev[3],'All clients');
  $('#task-client').innerHTML=clientOptions(prev[4],'All businesses',true);
  renderOverview();renderLeads();renderTasks();renderPlans();setMsg('Workspace synced · '+new Date().toLocaleTimeString('en-PH',{timeZone:'Asia/Manila',hour:'numeric',minute:'2-digit'}));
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
   if(l){controls+='<div class="task-links"><b>Client plan</b><div>'+(model.plans.some(p=>p.lead_id===l.id)?'<button type="button" class="button secondary" data-view-plan="'+E(l.id)+'">View weekly plan</button>':'<button type="button" class="button secondary" data-new-plan="'+E(l.id)+'">Create weekly plan</button>')+'</div></div>';controls+='<div class="task-links"><b>Linked tasks</b><div>'+model.tasks.filter(t=>t.lead_id===l.id).map(t=>'<button type="button" class="button secondary" data-task="'+E(t.id)+'">'+E(t.title)+'</button>').join('')+'</div><button type="button" class="button secondary" data-new-task="'+E(l.id)+'">Add linked task</button></div>';}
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
 if(n.dataset.newPlan){$('#editor').close();openPlan(n.dataset.newPlan);}
 if(n.dataset.viewPlan){$('#editor').close();$('#plan-client-filter').value=n.dataset.viewPlan;show('plans');}
});
$('#create-lead').onclick=$('#lead-add').onclick=()=>openEditor('lead');
$('#task-add').onclick=()=>openEditor('task');$('#refresh').onclick=load;
$('#logout').onclick=async()=>{if(model.identity.mode==='access'){location.href='/cdn-cgi/access/logout';return;}try{await api('/api/logout','POST',{});location.replace('/workspace/login.html');}catch(e){setMsg(e.message,true);}};
$('#close').onclick=$('#cancel').onclick=()=>$('#editor').close();
for(const s of ['#lead-search','#lead-stage','#lead-owner'])$(s).addEventListener('input',renderLeads);
for(const s of ['#task-search','#task-filter','#task-owner','#task-client'])$(s).addEventListener('input',renderTasks);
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

function clientOptions(value,placeholder,internal=false,unplanned=false){
 const candidates=model.leads.filter(l=>!unplanned||!model.plans.some(p=>p.lead_id===l.id));
 return '<option value="">'+E(placeholder)+'</option>'+(internal?'<option value="internal"'+(value==='internal'?' selected':'')+'>Internal</option>':'')+candidates.map(l=>'<option value="'+E(l.id)+'"'+(value===l.id?' selected':'')+'>'+E(l.business)+'</option>').join('');
}
const programFor=key=>model.programs.find(p=>p.key===key);
function planMatches(t,filter){return !filter||(filter==='open'&&active(t))||(filter==='overdue'&&late(t))||(filter==='week'&&soon(t))||(filter==='done'&&!active(t));}
function renderPlans(){
 const client=$('#plan-client-filter').value,filter=$('#plan-status-filter').value;
 const selected=model.plans.filter(p=>!client||p.lead_id===client);
 const cards=selected.map(p=>{
   const l=leadFor(p.lead_id),program=programFor(p.program_key);if(!l||!program)return '';
   const tasks=p.task_ids.map(id=>model.tasks.find(t=>t.id===id&&t.lead_id===p.lead_id)).filter(Boolean),done=tasks.filter(t=>t.status==='Done').length,total=p.task_ids.length,missing=total-tasks.length;
   const due=tasks.filter(t=>late(t)||soon(t)).length;
   const rows=tasks.filter(t=>planMatches(t,filter)).map(t=>'<tr><td><b>'+E(t.title)+'</b><small>'+E(t.notes)+'</small></td><td>'+E(displayDate(t.due_date))+(late(t)?'<small>'+badge('Overdue','late')+'</small>':'')+'</td><td>'+E(t.owner)+'</td><td>'+badge(t.status,t.status==='Done'?'done':'')+'</td><td><button class="button secondary" data-task="'+E(t.id)+'">Edit</button></td></tr>').join('');
   return '<article class="client-plan"><div class="client-plan-head"><div><h3>'+E(l.business)+'</h3><p>'+E(program.name)+' · Started '+E(displayDate(p.start_date))+' · '+E(p.owner)+'</p></div>'+badge(due?due+' due / overdue':'No due milestones',due?'late':'done')+'</div><div class="plan-progress"><progress value="'+done+'" max="'+total+'" aria-label="Completed milestones"></progress><strong>'+done+' of '+total+' completed</strong></div>'+(missing?'<p class="status error">'+missing+' planned milestone(s) were deleted or moved. They are not counted as complete.</p>':'')+'<details class="plan-details"'+(client||selected.length===1?' open':'')+'><summary>Weekly deliverables ('+tasks.length+')</summary>'+(rows?'<div class="table-wrap"><table><thead><tr><th>Milestone & deliverable</th><th>Due</th><th>Owner</th><th>Status</th><th></th></tr></thead><tbody>'+rows+'</tbody></table></div>':empty('No milestones match this filter.'))+'</details></article>';
 }).join('');
 const unplanned=model.leads.filter(l=>!model.plans.some(p=>p.lead_id===l.id)&&(!client||l.id===client)&&(client||l.status==='Active client'));
 $('#plan-list').innerHTML=cards+(unplanned.length?'<div class="unplanned"><h3>Clients without a weekly plan</h3>'+unplanned.map(l=>'<div class="event"><div><b>'+E(l.business)+'</b><small>'+E(l.program||'Program not selected')+'</small></div><button class="button secondary" data-new-plan="'+E(l.id)+'">Create plan</button></div>').join('')+'</div>':'')+(!cards&&!unplanned.length?empty('No client delivery plan yet. Create one for a saved inquiry or client.'): '');
}
function previewPlan(){
 const program=programFor($('#plan-program').value);
 if(!program){$('#plan-preview').innerHTML='';return;}
 const start=$('#plan-start').value;const startDate=new Date(start+'T00:00:00Z');
 const valid=!!start&&!Number.isNaN(startDate.getTime());
 const last=valid?new Date(startDate):null;let final='';
 if(last){last.setUTCDate(last.getUTCDate()+program.implementationWeeks*7);const day=last.getUTCDate();last.setUTCDate(1);last.setUTCMonth(last.getUTCMonth()+1);const cap=new Date(Date.UTC(last.getUTCFullYear(),last.getUTCMonth()+1,0)).getUTCDate();last.setUTCDate(Math.min(day,cap)-1);final=last.toISOString().slice(0,10);}
 $('#plan-preview').innerHTML='<h3>'+program.weeks.length+' weekly milestones'+(final?' · final sign-off '+E(displayDate(final)):'')+'</h3><p>Includes the full one-month live test run. The milestones become editable tasks on this client.</p><ol>'+program.weeks.map((m,i)=>'<li><b>Week '+(i+1)+' · '+E(m.title)+'</b><small>'+E(m.deliverable)+'</small></li>').join('')+'</ol>';
}
function selectProgramForClient(){
 const lead=leadFor($('#plan-client').value);const program=model.programs.find(p=>p.name===lead?.program||p.old===lead?.program);
 if(program)$('#plan-program').value=program.key;
 if(model.owners.includes(lead?.owner))$('#plan-owner').value=lead.owner;
 previewPlan();
}
function openPlan(leadId=''){
 if(!ready){setMsg('Wait for your secure workspace to connect.',true);return;}
 const unplanned=model.leads.filter(l=>!model.plans.some(p=>p.lead_id===l.id));
 if(!unplanned.length){setMsg('Add a client or inquiry without a weekly plan first.',true);return;}
 $('#plan-client').innerHTML=clientOptions(leadId,'Select a client',false,true);
 $('#plan-program').innerHTML='<option value="">Select a program</option>'+model.programs.map((p,i)=>'<option value="'+E(p.key)+'">Program '+(i+1)+' · '+E(p.name)+'</option>').join('');
 $('#plan-owner').innerHTML=opt(model.owners,model.owners.includes(model.identity.name)?model.identity.name:model.owners[0]);
 $('#plan-start').value=today();$('#plan-message').textContent='';
 selectProgramForClient();$('#plan-editor').showModal();
}
$('#plan-add').onclick=()=>openPlan($('#plan-client-filter').value);
$('#plan-close').onclick=$('#plan-cancel').onclick=()=>$('#plan-editor').close();
$('#plan-client').onchange=selectProgramForClient;$('#plan-program').onchange=$('#plan-start').onchange=previewPlan;
$('#plan-client-filter').onchange=$('#plan-status-filter').onchange=renderPlans;
$('#plan-form').onsubmit=async e=>{
 e.preventDefault();const d=Object.fromEntries(new FormData(e.currentTarget)),n=$('#plan-message');$('#plan-save').disabled=true;n.textContent='Creating weekly deliverables…';n.classList.remove('error');
 try{const r=await api('/api/team/clients/'+encodeURIComponent(d.lead_id)+'/plan','POST',d);$('#plan-editor').close();await load();$('#plan-client-filter').value=d.lead_id;show('plans');setMsg(r.count+' weekly deliverables created for '+(leadFor(d.lead_id)?.business||'client')+'.');}
 catch(err){n.textContent=err.message;n.classList.add('error');}finally{$('#plan-save').disabled=false;}
};
$('#date').textContent=new Intl.DateTimeFormat('en-PH',{weekday:'long',month:'long',day:'numeric',year:'numeric',timeZone:'Asia/Manila'}).format(new Date());
load();
})();
