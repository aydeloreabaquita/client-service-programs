// Run initializeStride once in the Stride Google account.
// Add the SHEETS_SYNC_TOKEN project script property, then run activateSync.
// The Cloudflare workspace remains the editable source of truth.
const STRIDE_ENDPOINT = 'https://stride-virtual-support.stridevirtualsupport.workers.dev/api/integrations/sheets';
const STRIDE_TZ = 'Asia/Manila';
const LEAD_HEADERS = ['Lead ID','Date received (Manila)','Business','Contact person','Email','Phone / WhatsApp','Program','Business description','Requested work','Stage','Assigned to','Internal notes','Source','Consent recorded','Last updated (Manila)'];
const TASK_HEADERS = ['Task ID','Lead ID','Business','Task','Type','Due date','Assigned to','Status','Notes','Last updated (Manila)'];

function initializeStride() {
  const p = PropertiesService.getScriptProperties();
  if (p.getProperty('SPREADSHEET_ID')) {
    console.log(SpreadsheetApp.openById(p.getProperty('SPREADSHEET_ID')).getUrl());
    return;
  }
  const ss = SpreadsheetApp.create('Stride | Private Leads & Operations');
  p.setProperty('SPREADSHEET_ID', ss.getId());
  ss.setSpreadsheetTimeZone(STRIDE_TZ);
  const dashboard = ss.getSheets()[0].setName('Dashboard');
  const leads = ss.insertSheet('Leads');
  const tasks = ss.insertSheet('Deliverables & Reminders');
  initTable_(leads, LEAD_HEADERS, [245,165,205,175,240,155,200,330,360,155,155,275,110,125,165]);
  initTable_(tasks, TASK_HEADERS, [245,245,205,260,145,115,155,125,300,165]);
  dashboard.setHiddenGridlines(true);
  dashboard.setColumnWidth(1,28);dashboard.setColumnWidth(2,235);dashboard.setColumnWidth(3,330);
  dashboard.getRange('B2:C2').merge().setValue('STRIDE  |  Operations dashboard').setFontSize(17).setFontWeight('bold').setFontColor('#ffffff').setBackground('#102333');
  dashboard.setRowHeight(2,40);
  dashboard.getRange('B4:C10').setValues([
    ['Sync status','Awaiting connection'],['Last successful sync','Not yet synced'],['New inquiries',0],['Active clients',0],['Upcoming (7 days)',0],['Overdue tasks',0],['Total inquiries',0]
  ]).setFontFamily('Arial').setFontSize(11);
  dashboard.getRange('B4:B10').setFontWeight('bold').setBackground('#e6f2f3').setFontColor('#102333');
  dashboard.getRange('B12:C12').merge().setValue('This is an automatically refreshed private copy. Edit leads and tasks in the Stride team workspace; sheet edits in synced tabs are replaced.').setWrap(true).setFontColor('#40535a');
  dashboard.setRowHeight(12,65);
  dashboard.getRange('B14').setValue('Team workspace').setFontWeight('bold');
  dashboard.getRange('C14').setValue('https://stride-virtual-support.stridevirtualsupport.workers.dev/workspace/');
  dashboard.getRange('B15').setValue('Owners').setFontWeight('bold');
  dashboard.getRange('C15').setValue('Aydelore Abaquita • Jayson Alcayde');
  ss.setActiveSheet(dashboard);
  console.log(ss.getUrl());
}

function initTable_(sheet, headers, widths) {
  sheet.setFrozenRows(1);
  sheet.getRange(1,1,1,headers.length).setValues([headers]).setBackground('#102333').setFontColor('#ffffff').setFontWeight('bold').setFontFamily('Arial').setWrap(true);
  sheet.setRowHeight(1,38);
  widths.forEach((w,i)=>sheet.setColumnWidth(i+1,w));
  sheet.getRange(2,1,sheet.getMaxRows()-1,headers.length).setNumberFormat('@').setFontFamily('Arial').setVerticalAlignment('top').setWrap(true);
  sheet.getRange(1,1,sheet.getMaxRows(),headers.length).createFilter();
}

// Do not let user-submitted strings become Sheet formulas.
function safeCell_(value) {
  if(value===undefined||value===null)return '';
  if(typeof value==='number'||typeof value==='boolean')return value;
  const s=String(value);
  return /^[\s\u0000-\u001f]*[=+\-@]/.test(s)?"'"+s:s;
}
function manilaTime_(value) {
  if(!value)return '';
  const d=new Date(value);
  return isNaN(d.getTime())?safeCell_(value):Utilities.formatDate(d, STRIDE_TZ, 'yyyy-MM-dd HH:mm:ss');
}
function replaceRows_(sheet, rows, cols) {
  const oldCount=Math.max(0,sheet.getLastRow()-1);
  if(rows.length+1>sheet.getMaxRows())sheet.insertRowsAfter(sheet.getMaxRows(),rows.length+1-sheet.getMaxRows());
  if(rows.length){
    const range=sheet.getRange(2,1,rows.length,cols);
    range.setNumberFormat('@').setWrap(true).setVerticalAlignment('top');
    range.setValues(rows.map(row=>row.map(safeCell_)));
  }
  if(oldCount>rows.length)sheet.getRange(rows.length+2,1,oldCount-rows.length,cols).clearContent();
}

function syncStride() {
  const lock=LockService.getScriptLock();
  if(!lock.tryLock(10000))return;
  let dashboard;
  try {
    const p=PropertiesService.getScriptProperties();
    const id=p.getProperty('SPREADSHEET_ID'),token=p.getProperty('SHEETS_SYNC_TOKEN');
    if(!id||!token||token.length<32)throw new Error('Initialize the spreadsheet and configure the sync token first.');
    const ss=SpreadsheetApp.openById(id);
    dashboard=ss.getSheetByName('Dashboard');
    const res=UrlFetchApp.fetch(STRIDE_ENDPOINT,{method:'get',headers:{Authorization:'Bearer '+token},followRedirects:false,muteHttpExceptions:true});
    if(res.getResponseCode()!==200)throw new Error('Sync endpoint unavailable: HTTP '+res.getResponseCode());
    const d=JSON.parse(res.getContentText());
    if(d.version!==1||!Array.isArray(d.leads)||!Array.isArray(d.tasks))throw new Error('Unrecognized sync response.');
    const businesses=new Map(d.leads.map(l=>[l.id,l.business]));
    const leads=d.leads.map(l=>[l.id,manilaTime_(l.created_at),l.business,l.contact,l.email,l.phone,l.program,l.description,l.request,l.status,l.owner,l.notes,l.source,l.consent?'Yes':'No',manilaTime_(l.updated_at)]);
    const tasks=d.tasks.map(t=>[t.id,t.lead_id||'',businesses.get(t.lead_id)||'Internal',t.title,t.kind,t.due_date,t.owner,t.status,t.notes,manilaTime_(t.updated_at)]);
    replaceRows_(ss.getSheetByName('Leads'),leads,LEAD_HEADERS.length);
    replaceRows_(ss.getSheetByName('Deliverables & Reminders'),tasks,TASK_HEADERS.length);
    const now=new Date(),today=Utilities.formatDate(now,STRIDE_TZ,'yyyy-MM-dd'),week=Utilities.formatDate(new Date(now.getTime()+7*86400000),STRIDE_TZ,'yyyy-MM-dd');
    const open=d.tasks.filter(t=>t.status!=='Done');
    dashboard.getRange('C4:C10').setValues([['Connected'],[manilaTime_(d.generated_at)],[d.leads.filter(l=>l.status==='New').length],[d.leads.filter(l=>l.status==='Active client').length],[open.filter(t=>t.due_date>=today&&t.due_date<=week).length],[open.filter(t=>t.due_date<today).length],[d.leads.length]]);
  }catch(e){
    if(dashboard)dashboard.getRange('C4').setValue('Sync failed — last successful records retained where possible');
    throw e;
  }finally{lock.releaseLock();}
}

function activateSync() {
  syncStride();
  if(!ScriptApp.getProjectTriggers().some(t=>t.getHandlerFunction()==='syncStride')){
    ScriptApp.newTrigger('syncStride').timeBased().everyMinutes(5).create();
  }
  console.log('Google Sheets sync activated: '+SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID')).getUrl());
}
