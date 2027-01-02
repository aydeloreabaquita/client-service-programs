import PROGRAMS from './program-plans.mjs';
const OWNERS=['Aydelore Abaquita','Jayson Alcayde'];
const STATUSES=['New','Contacted','Discovery booked','Proposal sent','Active client','On hold','Closed'];
const TYPES=['Deliverable','Reminder','Follow-up','Discovery call','Test run'];
const TASK_STATUS=['Open','In progress','Done'];
const MAX_BODY=16000;
const JSON_HEADERS={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:JSON_HEADERS});
const fail=(error,status=400)=>reply({error},status);
const text=(value,max=1800)=>typeof value==='string'?value.trim().slice(0,max):'';
const allowed=(v,list,defaultValue)=>list.includes(v)?v:defaultValue;
const id=()=>crypto.randomUUID();
const time=()=>new Date().toISOString();
function decode(s){let b=s.replace(/-/g,'+').replace(/_/g,'/');return Uint8Array.from(atob(b.padEnd(Math.ceil(b.length/4)*4,'=')),c=>c.charCodeAt(0));}
function fromJson(s){return JSON.parse(new TextDecoder().decode(decode(s)));}
const cache=new Map();
async function accessIdentity(request,env){
  try{
    const issuer=(env.ACCESS_TEAM_URL||'').replace(/\/$/,'');
    const audience=env.ACCESS_AUD||'';
    const emails=(env.TEAM_EMAILS||'').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean);
    if(!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/i.test(issuer)||!audience||(emails.length!==2||new Set(emails).size!==2))return null;
    const jwt=request.headers.get('Cf-Access-Jwt-Assertion');
    if(!jwt||jwt.length>12000)return null;
    const parts=jwt.split('.');if(parts.length!==3)return null;
    const header=fromJson(parts[0]), claims=fromJson(parts[1]);
    const now=Math.floor(Date.now()/1000);
    if(header.alg!=='RS256'||!header.kid||claims.iss!==issuer||!(Array.isArray(claims.aud)&&claims.aud.includes(audience))||!Number.isFinite(claims.exp)||claims.exp<=now||!Number.isFinite(claims.iat)||claims.iat>now+60||(claims.nbf!==undefined&&(!Number.isFinite(claims.nbf)||claims.nbf>now))||claims.type!=='app')return null;
    const email=String(claims.email||'').toLowerCase();if(!emails.includes(email))return null;
    let keys=cache.get(issuer);if(!keys||keys.until<Date.now()||!keys.items.some(k=>k.kid===header.kid)){
      const r=await fetch(issuer+'/cdn-cgi/access/certs');if(!r.ok)return null;const j=await r.json();
      if(!Array.isArray(j.keys))return null;keys={items:j.keys,until:Date.now()+15*60*1000};cache.set(issuer,keys);
    }
    const jwk=keys.items.find(k=>k.kid===header.kid&&k.kty==='RSA');if(!jwk)return null;
    const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
    const verified=await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,decode(parts[2]),new TextEncoder().encode(parts[0]+'.'+parts[1]));
    return verified?{email,name:OWNERS[emails.indexOf(email)]}:null;
  }catch{return null;}
}
async function body(request){
  if(!/^application\/json(?:;|$)/i.test(request.headers.get('Content-Type')||''))throw Error('Expected JSON.');
  if(Number(request.headers.get('Content-Length')||0)>MAX_BODY)throw Error('Message is too large.');
  const reader=request.body?.getReader();if(!reader)throw Error('Missing request.');
  let size=0;const chunks=[];
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_BODY){await reader.cancel();throw Error('Message is too large.');}chunks.push(value);}
  const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.byteLength;}
  const obj=JSON.parse(new TextDecoder().decode(bytes));if(!obj||typeof obj!=='object'||Array.isArray(obj))throw Error('Invalid message.');return obj;
}
function leadFields(d){
  const result={business:text(d.business,140),contact:text(d.contact,100),email:text(d.email,160),phone:text(d.phone,45),program:text(d.program,100),description:text(d.description),request:text(d.request)};
  if(!result.business||!result.contact||!/^\S+@[^.\s]+\.[^\s]+$/.test(result.email)||result.phone.replace(/\D/g,'').length<7||!result.description||!result.request)throw Error('Please provide your business, name, valid email and phone number, business description and requested support.');
  return result;
}
function validDate(d){if(!/^\d{4}-\d{2}-\d{2}$/.test(d))return false;const t=new Date(d+'T00:00:00Z');return !isNaN(t)&&t.toISOString().slice(0,10)===d;}
function requireOrigin(req){return req.headers.get('Origin')===new URL(req.url).origin;}
function available(env){return !!(env.DB&&env.TURNSTILE_SITE_KEY&&env.TURNSTILE_SECRET);}
async function turnstileCheck(token,env,req){
  if(typeof token!=='string'||token.length>2048||!token)return false;
  const f=new FormData();f.append('secret',env.TURNSTILE_SECRET);f.append('response',token);
  const ip=req.headers.get('CF-Connecting-IP');if(ip)f.append('remoteip',ip);
  const r=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',body:f});const v=await r.json();
  return v.success===true&&v.hostname===new URL(req.url).hostname;
}
async function insertLead(env,d,source,consent,owner='Unassigned',status='New',notes=''){
  const lead=leadFields(d), key=id(), created=time();
  await env.DB.prepare('INSERT INTO leads (id,business,contact,email,phone,program,description,request,status,owner,notes,source,consent,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').bind(key,lead.business,lead.contact,lead.email,lead.phone,lead.program,lead.description,lead.request,status,owner,notes,source,consent,created,created).run();return key;
}
// Dedicated least-privilege credential for the business-owned Sheets sync.
// Never accept this credential for the normal team API or workspace.
async function syncAuthorized(request,env){
  const secret=env.SHEETS_SYNC_TOKEN;
  const auth=request.headers.get('Authorization')||'';
  if(typeof secret!=='string'||secret.length<32||!auth.startsWith('Bearer ')||auth.length>256)return false;
  const hash=async value=>new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)));
  const [actual,expected]=await Promise.all([hash(auth.slice(7)),hash(secret)]);
  let diff=0;for(let i=0;i<expected.length;i++)diff|=actual[i]^expected[i];return diff===0;
}
async function sheetsSnapshot(request,env){
  if(request.method!=='GET')return fail('Method not allowed.',405);
  if(!(await syncAuthorized(request,env)))return fail('Not authorized.',401);
  if(!env.DB)return fail('Database is not configured.',503);
  const [leads,tasks]=await env.DB.batch([
    env.DB.prepare('SELECT id,business,contact,email,phone,program,description,request,status,owner,notes,source,consent,created_at,updated_at FROM leads ORDER BY created_at DESC'),
    env.DB.prepare('SELECT id,lead_id,title,kind,due_date,owner,status,notes,created_at,updated_at FROM tasks ORDER BY due_date,created_at')
  ]);
  return reply({version:1,generated_at:time(),leads:leads.results,tasks:tasks.results});
}
const SESSION_COOKIE='__Host-stride_session';
const SESSION_SECONDS=8*60*60;
const digest=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),v=>v.toString(16).padStart(2,'0')).join('');
// Each founder has an independently configured Worker secret. No shared or default password.
function passwordAccounts(env){
  const entries=[{username:'aydelorea',name:OWNERS[0],password:env.PORTAL_PASSWORD_AYDELOREA},{username:'jaysona',name:OWNERS[1],password:env.PORTAL_PASSWORD_JAYSONA}];
  const configured=entries.filter(a=>typeof a.password==='string'&&a.password.length>=20&&a.password.length<=256);
  if(configured.length===2&&configured[0].password===configured[1].password)return [];
  return configured;
}
function passwordEnabled(env){return available(env)&&passwordAccounts(env).length>0;}
function sameDigest(a,b){if(typeof a!=='string'||a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0;}
function cookieToken(req){const found=(req.headers.get('Cookie')||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(SESSION_COOKIE+'='));const token=found?.slice(SESSION_COOKIE.length+1)||'';return /^[a-f0-9]{64}$/.test(token)?token:null;}
function sessionCookie(token,maxAge){return SESSION_COOKIE+'='+token+'; Path=/; Max-Age='+maxAge+'; Secure; HttpOnly; SameSite=Strict';}
function cookieReply(data,token,maxAge,status=200){return new Response(JSON.stringify(data),{status,headers:{...JSON_HEADERS,'Set-Cookie':sessionCookie(token,maxAge)}});}
async function credentialTag(account,tokenHash){return digest('Stride session v2:'+tokenHash+':'+account.username+':'+account.password);}
async function sessionIdentity(req,env){
  if(!passwordEnabled(env))return null;
  const token=cookieToken(req);if(!token)return null;
  const tokenHash=await digest(token);
  const row=await env.DB.prepare('SELECT expires_at,credential_tag FROM portal_sessions WHERE token_hash=?').bind(tokenHash).first();
  if(!row||row.expires_at<=Math.floor(Date.now()/1000))return null;
  for(const account of passwordAccounts(env)){
    if(sameDigest(row.credential_tag,await credentialTag(account,tokenHash)))return {username:account.username,name:account.name,mode:'password'};
  }
  return null;
}
async function ensureAuthTables(env){
  // Idempotent setup for existing D1 deployments. No customer records are changed.
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS portal_sessions (token_hash TEXT PRIMARY KEY, expires_at INTEGER NOT NULL, credential_tag TEXT NOT NULL)').run();
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS portal_login_attempts (bucket TEXT PRIMARY KEY, n INTEGER NOT NULL, expires_at INTEGER NOT NULL)').run();
}
async function incrementAttempt(env,bucket,expiry){
  const r=await env.DB.prepare('INSERT INTO portal_login_attempts(bucket,n,expires_at) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET n=n+1 RETURNING n').bind(bucket,expiry).first();
  return r.n;
}
async function passwordLogin(req,env){
  if(!requireOrigin(req))return fail('Invalid request origin.',403);
  if(!passwordEnabled(env))return fail('Dashboard login is not yet configured.',503);
  const d=await body(req);
  if(typeof d.username!=='string'||typeof d.password!=='string'||d.username.length>40||d.password.length>256)return fail('Invalid username or password.',401);
  if(!(await turnstileCheck(d.turnstileToken,env,req)))return fail('Security verification expired or failed. Please try again.',403);
  await ensureAuthTables(env);
  const now=Math.floor(Date.now()/1000),windowId=Math.floor(now/900),expiry=(windowId+1)*900;
  const ip=await digest('Stride IP v2:'+env.TURNSTILE_SECRET+'|'+(req.headers.get('CF-Connecting-IP')||'unknown'));
  const n=await incrementAttempt(env,'ip:'+ip+':'+windowId,expiry);
  if(n>6)return fail('Too many attempts. Please try again in 15 minutes.',429);
  const g=await incrementAttempt(env,'team:'+windowId,expiry);
  if(g>30)return fail('Too many attempts. Please try again in 15 minutes.',429);
  const account=passwordAccounts(env).find(a=>a.username===d.username.trim().toLowerCase());
  const [a,b]=await Promise.all([digest(d.password),digest(account?.password||'Stride invalid account placeholder')]);
  if(!sameDigest(a,b)||!account)return fail('Invalid username or password.',401);
  const token=Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('');
  // A sign-in must not revoke the other founder's session. Rotation invalidates only matching old credentials.
  await env.DB.prepare('DELETE FROM portal_sessions WHERE expires_at<=?').bind(now).run();
  await env.DB.prepare('DELETE FROM portal_login_attempts WHERE expires_at<=?').bind(now).run();
  const tokenHash=await digest(token);
  await env.DB.prepare('INSERT INTO portal_sessions(token_hash,expires_at,credential_tag) VALUES(?,?,?)').bind(tokenHash,now+SESSION_SECONDS,await credentialTag(account,tokenHash)).run();
  return cookieReply({ok:true},token,SESSION_SECONDS);
}
async function passwordLogout(req,env){
  if(!requireOrigin(req))return fail('Invalid request origin.',403);
  const token=cookieToken(req);if(token&&passwordEnabled(env)){await ensureAuthTables(env);await env.DB.prepare('DELETE FROM portal_sessions WHERE token_hash=?').bind(await digest(token)).run();}
  return cookieReply({ok:true},'',0);
}
// Weekly project templates are explicitly applied by a founder, never automatically on an inquiry.
async function ensurePlanTable(env){
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS client_plans (lead_id TEXT PRIMARY KEY REFERENCES leads(id) ON DELETE CASCADE, program_key TEXT NOT NULL, start_date TEXT NOT NULL, owner TEXT NOT NULL, task_ids TEXT NOT NULL, created_at TEXT NOT NULL)').run();
}
function addDays(date,n){const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
function addCalendarMonth(date){
  const d=new Date(date+'T00:00:00Z'),day=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+1);
  const end=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();
  d.setUTCDate(Math.min(day,end));return d.toISOString().slice(0,10);
}
async function applyPlan(request,env,identity,leadId){
  const d=await body(request),program=PROGRAMS.find(p=>p.key===d.program_key),start=text(d.start_date,10);
  if(!program||!validDate(start)||start<'2000-01-01'||start>'2099-12-31'||!OWNERS.includes(d.owner))return fail('Choose a program, valid start date and owner.');
  if(!(await env.DB.prepare('SELECT id FROM leads WHERE id=?').bind(leadId).first()))return fail('Selected business not found.',404);
  await ensurePlanTable(env);
  if(await env.DB.prepare('SELECT lead_id FROM client_plans WHERE lead_id=?').bind(leadId).first())return fail('This client already has a weekly plan. Edit the linked deliverables instead.',409);
  const created=time(),ids=program.weeks.map(()=>id()),pilotStart=addDays(start,program.implementationWeeks*7);
  const endOfPilot=addDays(addCalendarMonth(pilotStart),-1);
  const insert=env.DB.prepare('INSERT INTO client_plans(lead_id,program_key,start_date,owner,task_ids,created_at) VALUES(?,?,?,?,?,?)').bind(leadId,program.key,start,d.owner,JSON.stringify(ids),created);
  const statements=[insert,...program.weeks.map((milestone,i)=>{
    const isFinal=i===program.weeks.length-1,due=isFinal?endOfPilot:addDays(start,(i+1)*7-1),title='Week '+String(i+1).padStart(2,'0')+' · '+milestone.title;
    return env.DB.prepare('INSERT INTO tasks(id,lead_id,title,kind,due_date,owner,status,notes,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)').bind(ids[i],leadId,title,milestone.kind,due,d.owner,'Open',milestone.deliverable,created,created);
  })];
  try{await env.DB.batch(statements);}catch(e){
    if(await env.DB.prepare('SELECT lead_id FROM client_plans WHERE lead_id=?').bind(leadId).first())return fail('This client already has a weekly plan.',409);
    throw e;
  }
  return reply({ok:true,count:ids.length,program:program.name,pilot_start:pilotStart,pilot_end:endOfPilot},201);
}
async function privateApi(request,env,identity,path){
  if(!env.DB)return fail('Database is not configured.',503);
  const method=request.method;
  if(method!=='GET'&&!requireOrigin(request))return fail('Invalid request origin.',403);
  if(path==='/api/team/bootstrap'&&method==='GET'){
    await ensurePlanTable(env);
    const [leads,tasks,plans]=await env.DB.batch([env.DB.prepare('SELECT * FROM leads ORDER BY created_at DESC'),env.DB.prepare('SELECT * FROM tasks ORDER BY due_date,created_at'),env.DB.prepare('SELECT * FROM client_plans ORDER BY start_date')]);
    return reply({identity,owners:OWNERS,statuses:STATUSES,taskKinds:TYPES,leads:leads.results,tasks:tasks.results,programs:PROGRAMS.map(({key,name,old,months,weeks,implementationWeeks})=>({key,name,old,months,weeks,implementationWeeks})),plans:plans.results.map(p=>({...p,task_ids:JSON.parse(p.task_ids)}))});
  }
  if(path==='/api/team/leads'&&method==='POST'){
    const d=await body(request),key=await insertLead(env,d,'Manual entry',0,allowed(d.owner,['Unassigned',...OWNERS],'Unassigned'),allowed(d.status,STATUSES,'New'),text(d.notes,3000));return reply({id:key},201);
  }
  const planMatch=path.match(/^\/api\/team\/clients\/([a-f0-9-]{36})\/plan$/);
  if(planMatch&&method==='POST')return await applyPlan(request,env,identity,planMatch[1]);
  const leadMatch=path.match(/^\/api\/team\/leads\/([a-f0-9-]{36})$/);
  if(leadMatch&&method==='PATCH'){
    const d=await body(request),key=leadMatch[1];const lead=leadFields(d);
    if(!STATUSES.includes(d.status)||!['Unassigned',...OWNERS].includes(d.owner))return fail('Invalid status or owner.');
    const r=await env.DB.prepare('UPDATE leads SET business=?,contact=?,email=?,phone=?,program=?,description=?,request=?,status=?,owner=?,notes=?,updated_at=? WHERE id=?').bind(lead.business,lead.contact,lead.email,lead.phone,lead.program,lead.description,lead.request,d.status,d.owner,text(d.notes,3000),time(),key).run();return r.meta.changes?reply({ok:true}):fail('Inquiry not found.',404);
  }
  if(leadMatch&&method==='DELETE'){
    const r=await env.DB.prepare('DELETE FROM leads WHERE id=?').bind(leadMatch[1]).run();return r.meta.changes?reply({ok:true}):fail('Inquiry not found.',404);
  }
  const taskMatch=path.match(/^\/api\/team\/tasks\/([a-f0-9-]{36})$/);
  if((path==='/api/team/tasks'&&method==='POST')||(taskMatch&&method==='PATCH')){
    const d=await body(request), title=text(d.title,180),kind=d.kind,due=text(d.due_date,10),owner=d.owner,status=d.status,notes=text(d.notes,2400),leadId=d.lead_id||null;
    if(!title||!TYPES.includes(kind)||!validDate(due)||!OWNERS.includes(owner)||!TASK_STATUS.includes(status))return fail('Provide a task, type, valid due date, owner and status.');
    if(leadId&&!(await env.DB.prepare('SELECT id FROM leads WHERE id=?').bind(leadId).first()))return fail('Selected business not found.');
    if(taskMatch){
      const r=await env.DB.prepare('UPDATE tasks SET lead_id=?,title=?,kind=?,due_date=?,owner=?,status=?,notes=?,updated_at=? WHERE id=?').bind(leadId,title,kind,due,owner,status,notes,time(),taskMatch[1]).run();return r.meta.changes?reply({ok:true}):fail('Task not found.',404);
    }
    const key=id(),created=time();await env.DB.prepare('INSERT INTO tasks (id,lead_id,title,kind,due_date,owner,status,notes,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)').bind(key,leadId,title,kind,due,owner,status,notes,created,created).run();return reply({id:key},201);
  }
  if(taskMatch&&method==='DELETE'){const r=await env.DB.prepare('DELETE FROM tasks WHERE id=?').bind(taskMatch[1]).run();return r.meta.changes?reply({ok:true}):fail('Task not found.',404);}
  return fail('Not found.',404);
}
function privateAsset(response,login=false){
 const headers=new Headers(response.headers);headers.set('Cache-Control','private, no-store');headers.set('X-Content-Type-Options','nosniff');headers.set('Referrer-Policy','no-referrer');headers.set('X-Frame-Options','DENY');headers.set('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
 if(login)headers.set('Content-Security-Policy',"default-src 'self'; script-src 'self' https://challenges.cloudflare.com; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-src https://challenges.cloudflare.com; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
 return new Response(response.body,{status:response.status,headers});
}
export default {async fetch(request,env){
 const url=new URL(request.url),path=url.pathname,method=request.method;
 if(/%[0-9a-f]{2}/i.test(path))return fail('Not found.',404);
 try{
  if(path==='/api/integrations/sheets')return await sheetsSnapshot(request,env);
  if(path==='/api/login/config'&&method==='GET')return reply({enabled:passwordEnabled(env),sitekey:passwordEnabled(env)?env.TURNSTILE_SITE_KEY:''});
  if(path==='/api/login'&&method==='POST')return await passwordLogin(request,env);
  if(path==='/api/logout'&&method==='POST')return await passwordLogout(request,env);
  if(['/workspace/login.html','/workspace/login.js','/workspace/login.css'].includes(path)&&['GET','HEAD'].includes(method))return privateAsset(await env.ASSETS.fetch(request),true);
  if(path==='/api/config'&&method==='GET')return reply({accepting:available(env),sitekey:available(env)?env.TURNSTILE_SITE_KEY:''});
  if(path==='/api/inquiries'&&method==='POST'){
    if(!available(env))return fail('Website messaging is not configured. Please use email or WhatsApp.',503);
    if(!requireOrigin(request))return fail('Invalid request origin.',403);
    const d=await body(request);
    if(d.website||d.consent!=='on')return fail('Please confirm your consent and retry.');
    leadFields(d);
    if(!(await turnstileCheck(d.turnstileToken,env,request)))return fail('Security verification expired or failed. Please try again.',403);
    const key=await insertLead(env,d,'Website',1);
    return reply({reference:key.slice(0,8).toUpperCase()},201);
  }
  if(path==='/workspace'||path.startsWith('/workspace/')||path==='/api/team'||path.startsWith('/api/team/')){
    const access=await accessIdentity(request,env);
    const identity=access?{...access,mode:'access'}:await sessionIdentity(request,env);
    if(!identity){
      if(path==='/workspace'||path==='/workspace/')return passwordEnabled(env)?Response.redirect(url.origin+'/workspace/login.html',302):privateAsset(new Response('Private Stride workspace. Dashboard sign-in is not yet configured.',{status:401,headers:{'Content-Type':'text/plain; charset=utf-8'}}));
      return fail('Sign in with an authorized Stride team account.',401);
    }
    if(path.startsWith('/api/team'))return await privateApi(request,env,identity,path);
    if(!['GET','HEAD'].includes(method))return fail('Method not allowed.',405);
    if(path==='/workspace')return Response.redirect(url.origin+'/workspace/',302);
    if(path==="/workspace/"){const assetURL=new URL(request.url);assetURL.pathname="/workspace/index.html";return privateAsset(await env.ASSETS.fetch(new Request(assetURL,request)));}
    return privateAsset(await env.ASSETS.fetch(request));
  }
  if(path.startsWith('/api/'))return fail('Not found.',404);
  if(path==="/"){const assetURL=new URL(request.url);assetURL.pathname="/index.html";return await env.ASSETS.fetch(new Request(assetURL,request));}
  return await env.ASSETS.fetch(request);
 }catch(e){if(e instanceof SyntaxError||['Expected JSON.','Message is too large.','Missing request.','Invalid message.','Please provide your business, name, valid email and phone number, business description and requested support.'].includes(e.message))return fail(e instanceof SyntaxError?'Invalid JSON.':e.message,400);console.error('Stride request failed:',e.name);return fail('Unable to complete the request. Please try again.',503);}
}};
