const PRESENTATION_STATE_TAB_ = 'Rekod Majlis';
const PRESENTATION_ARCHIVE_TAB_ = 'Arkib Tahunan';
const PRESENTATION_ZONE_ = 'Asia/Kuala_Lumpur';
const PRESENTATION_CHUNK_SIZE_ = 40000;

function doPost(e){
  let request={};
  try{request=JSON.parse((e&&e.postData&&e.postData.contents)||'{}')}catch(_){return presentationJson_({ok:false,error:'Permintaan JSON tidak sah.'})}
  try{
    const token=PropertiesService.getScriptProperties().getProperty('PRESENTATION_SHARED_TOKEN');
    if(!token||!request.token||!presentationTokenEquals_(String(request.token),token))return presentationJson_({ok:false,error:'Unauthorized.'});
    switch(String(request.action||'')){
      case 'load': return presentationJson_({ok:true,state:presentationReadState_()});
      case 'save': return presentationJson_(presentationSaveState_(request.state));
      case 'reset': return presentationJson_(presentationReset_(request.newYear));
      case 'opr': return presentationJson_(presentationGenerateOpr_(request));
      default: return presentationJson_({ok:false,error:'Tindakan tidak dikenali.'});
    }
  }catch(error){
    console.error('Presentation service error: '+error);
    return presentationJson_({ok:false,error:String(error.message||'Ralat perkhidmatan rekod majlis.')});
  }
}

function generatePresentationToken(){
  const token=Utilities.getUuid()+Utilities.getUuid().replace(/-/g,'');
  console.log('PRESENTATION_SHARED_TOKEN — copy to Script Properties and Netlify Environment Variables: '+token);
  return token;
}

function authorizePresentationServices(){
  const id=PropertiesService.getScriptProperties().getProperty('PRESENTATION_SPREADSHEET_ID');
  if(!id)throw new Error('Set PRESENTATION_SPREADSHEET_ID in Script Properties first.');
  SpreadsheetApp.openById(id).getSheets();
  presentationStateSheet_();presentationArchiveSheet_();
  presentationWriteViews_(presentationEmptyState_(new Date().getFullYear()));
  presentationDriveFolder_();
  return 'Google Sheets and Drive access is ready.';
}

function presentationSpreadsheet_(){
  const id=PropertiesService.getScriptProperties().getProperty('PRESENTATION_SPREADSHEET_ID');
  if(!id)throw new Error('PRESENTATION_SPREADSHEET_ID belum ditetapkan.');
  return SpreadsheetApp.openById(id);
}
function presentationStateSheet_(){
  const ss=presentationSpreadsheet_();let sheet=ss.getSheetByName(PRESENTATION_STATE_TAB_);
  if(!sheet)sheet=ss.insertSheet(PRESENTATION_STATE_TAB_);
  if(sheet.getLastRow()===0){sheet.getRange(1,1,1,4).setValues([['Key','Bahagian','Data JSON','Dikemas Kini']]);sheet.setFrozenRows(1);sheet.getRange(1,1,1,4).setFontWeight('bold').setBackground('#6b2d0d').setFontColor('#fff0ce');}
  return sheet;
}
function presentationArchiveSheet_(){
  const ss=presentationSpreadsheet_();let sheet=ss.getSheetByName(PRESENTATION_ARCHIVE_TAB_);
  if(!sheet)sheet=ss.insertSheet(PRESENTATION_ARCHIVE_TAB_);
  const headers=['Tahun','Diarkibkan Pada','Nama Fail Drive','ID Fail Drive','Pautan Drive','Jumlah Pembentangan Selesai'];
  if(sheet.getLastRow()===0){sheet.getRange(1,1,1,headers.length).setValues([headers]);sheet.setFrozenRows(1);sheet.getRange(1,1,1,headers.length).setFontWeight('bold').setBackground('#6b2d0d').setFontColor('#fff0ce');}
  return sheet;
}
function presentationDriveFolder_(){
  const props=PropertiesService.getScriptProperties();const id=props.getProperty('PRESENTATION_DRIVE_FOLDER_ID');
  if(id)return DriveApp.getFolderById(id);
  const folder=DriveApp.createFolder('Rekod Majlis SMSTJ');props.setProperty('PRESENTATION_DRIVE_FOLDER_ID',folder.getId());return folder;
}
function presentationReadState_(){
  const sheet=presentationStateSheet_();if(sheet.getLastRow()<2)return presentationEmptyState_(new Date().getFullYear());
  const rows=sheet.getRange(2,1,sheet.getLastRow()-1,3).getDisplayValues().filter(row=>row[0]==='CURRENT').sort((a,b)=>Number(a[1])-Number(b[1]));
  if(!rows.length)return presentationEmptyState_(new Date().getFullYear());
  const json=rows.map(row=>row[2]).join('');
  try{return presentationNormalizeState_(JSON.parse(json))}catch(_){throw new Error('Data JSON dalam tab Rekod Majlis rosak. Jangan kosongkan tab; hubungi pentadbir.')}
}
function presentationSaveState_(state){
  const normalized=presentationNormalizeState_(state);
  const serialized=JSON.stringify(normalized);
  if(serialized.length>1000000)return {ok:false,error:'Data rekod melebihi had penyimpanan.'};
  const lock=LockService.getScriptLock();lock.waitLock(20000);
  try{presentationWriteState_(normalized);return {ok:true,savedAt:Utilities.formatDate(new Date(),PRESENTATION_ZONE_,'yyyy-MM-dd HH:mm:ss')}}
  finally{lock.releaseLock()}
}
function presentationWriteState_(state){
  const sheet=presentationStateSheet_();
  if(sheet.getLastRow()>1)sheet.getRange(2,1,sheet.getLastRow()-1,4).clearContent();
  const json=JSON.stringify(state),now=new Date(),chunks=[];
  for(let i=0;i<json.length;i+=PRESENTATION_CHUNK_SIZE_)chunks.push(['CURRENT',chunks.length+1,json.slice(i,i+PRESENTATION_CHUNK_SIZE_),now]);
  if(!chunks.length)chunks.push(['CURRENT',1,'{}',now]);
  sheet.getRange(2,1,chunks.length,4).setValues(chunks);
  presentationWriteViews_(state);
}
function presentationWriteViews_(state){
  const englishNames=['AL-BATANI','AL-FARABI','AL-FARGHANI','AL-KHAWARIZMI','AL-ZAHRAWI'];
  const languages=['BAHASA CINA KOMUNIKASI','BAHASA JEPUN','BAHASA JERMAN','BAHASA ARAB [A]','BAHASA ARAB [B]'];
  const english=[];const international=[];
  for(let form=5;form>=1;form--){
    englishNames.forEach((name,index)=>{const id='en-'+form+'-'+(index+1),item=state.presentations.english[id]||{};english.push([id,form+' '+name,form,item.done?'SELESAI':'',item.date||'',item.place||'',item.summary||'']);});
    languages.forEach((name,index)=>{const id='intl-'+form+'-'+(index+1),item=state.presentations.international[id]||{};international.push([id,name+' (TINGKATAN '+form+')',form,item.done?'SELESAI':'',item.date||'',item.place||'',item.summary||'']);});
  }
  presentationReplaceView_('Bahasa Inggeris',['ID','Kelas','Tingkatan','Status','Tarikh','Tempat','Ringkasan'],english);
  presentationReplaceView_('Bahasa Antarabangsa',['ID','Bahasa','Tingkatan','Status','Tarikh','Tempat','Ringkasan'],international);
  const meetings=[];
  ['official','cohort','friday'].forEach(category=>Object.keys(state.meetings[category]||{}).sort().forEach(date=>{const item=state.meetings[category][date]||{};meetings.push([date,category,item.types&&item.types.length?item.types.join(' / '):item.type||'',item.place||'',item.summary||'']);}));
  presentationReplaceView_('Perhimpunan Mingguan',['Tarikh','Kategori','Jenis','Tempat','Ringkasan'],meetings);
  const notes=[];Object.keys(state.oprNotes||{}).sort().forEach(week=>Object.keys(state.oprNotes[week]||{}).forEach(category=>{const note=state.oprNotes[week][category];if(note)notes.push([week,category,note]);}));
  presentationReplaceView_('Catatan OPR',['Minggu Bermula','Kategori','Catatan'],notes);
  const colors=Object.keys(state.colors||{}).sort((a,b)=>Number(a)-Number(b)).map(form=>[state.year,form,state.colors[form]]);
  presentationReplaceView_('Warna Tingkatan',['Tahun','Tingkatan','Warna Kad'],colors);
}
function presentationReplaceView_(name,headers,rows){
  const ss=presentationSpreadsheet_();let sheet=ss.getSheetByName(name);if(!sheet)sheet=ss.insertSheet(name);
  if(sheet.getLastRow()>0)sheet.getRange(1,1,sheet.getLastRow(),Math.max(sheet.getLastColumn(),headers.length)).clearContent();
  sheet.getRange(1,1,1,headers.length).setValues([headers]).setFontWeight('bold').setBackground('#6b2d0d').setFontColor('#fff0ce');
  sheet.setFrozenRows(1);
  if(rows.length)sheet.getRange(2,1,rows.length,headers.length).setValues(rows);
}
function presentationReset_(newYear){
  const year=Number(newYear);if(!Number.isInteger(year)||year<2020||year>2100)return {ok:false,error:'Tahun baharu tidak sah.'};
  const lock=LockService.getScriptLock();lock.waitLock(30000);
  try{
    const oldState=presentationReadState_();
    const fileName='Arkib-Rekod-Majlis-SMSTJ-'+oldState.year+'-'+Utilities.formatDate(new Date(),PRESENTATION_ZONE_,'yyyyMMdd-HHmmss')+'.json';
    const file=presentationDriveFolder_().createFile(fileName,JSON.stringify({archivedAt:new Date().toISOString(),state:oldState},null,2),MimeType.PLAIN_TEXT);
    const done=Object.values(oldState.presentations.english).filter(item=>item&&item.done).length+Object.values(oldState.presentations.international).filter(item=>item&&item.done).length;
    presentationArchiveSheet_().appendRow([oldState.year,new Date(),file.getName(),file.getId(),file.getUrl(),done]);
    const next=presentationEmptyState_(year);next.colors=oldState.colors||presentationDefaultColors_();
    presentationWriteState_(next);
    return {ok:true,state:next,archiveFileName:file.getName(),driveUrl:file.getUrl()};
  }finally{lock.releaseLock()}
}

function presentationGenerateOpr_(request){
  const start=String(request.weekStart||''),end=String(request.weekEnd||''),days=Array.isArray(request.days)?request.days:[];
  if(!presentationValidDate_(start)||!presentationValidDate_(end)||start>end||days.length!==5) return {ok:false,error:'Maklumat OPR mingguan tidak lengkap.'};
  const safeDays=days.map((day,index)=>({day:String(day.day||'').slice(0,20),category:String(day.category||'').slice(0,40),title:String(day.title||'').slice(0,180),date:String(day.date||''),duty:String(day.duty||'').slice(0,400),summary:String(day.summary||'').slice(0,5000),note:String(day.note||'').slice(0,2000)}));
  if(safeDays.some(day=>!presentationValidDate_(day.date)))return {ok:false,error:'Tarikh dalam OPR tidak sah.'};
  const doc=DocumentApp.create('OPR-Majlis-'+start+'-sementara');
  const body=doc.getBody();body.setPageWidth(595).setPageHeight(842).setMarginTop(42).setMarginBottom(42).setMarginLeft(42).setMarginRight(42);
  body.appendParagraph('OPR PERHIMPUNAN MINGGUAN').setHeading(DocumentApp.ParagraphHeading.HEADING1);
  body.appendParagraph('SEKOLAH MENENGAH SAINS TUANKU JAAFAR').setHeading(DocumentApp.ParagraphHeading.HEADING2);
  body.appendParagraph('MINGGU '+presentationDateDisplay_(start)+' — '+presentationDateDisplay_(end));
  safeDays.forEach(day=>{
    body.appendParagraph(day.day+' · '+day.title).setHeading(DocumentApp.ParagraphHeading.HEADING3);
    body.appendParagraph(presentationDateDisplay_(day.date)+(day.duty?' · BERTUGAS: '+day.duty:''));
    const text=[day.summary,day.note?'CATATAN: '+day.note:''].filter(Boolean).join('\n')||'Tiada catatan direkodkan.';
    body.appendParagraph(text);
  });
  doc.saveAndClose();
  const docFile=DriveApp.getFileById(doc.getId());
  const fileName='OPR-Majlis-SMSTJ-'+start+'.pdf';
  const blob=docFile.getAs(MimeType.PDF).setName(fileName);
  if(blob.getBytes().length>4300000){docFile.setTrashed(true);return {ok:false,error:'PDF OPR melebihi had saiz 4.3 MB.'};}
  const file=presentationDriveFolder_().createFile(blob);docFile.setTrashed(true);
  return {ok:true,pdfBase64:Utilities.base64Encode(blob.getBytes()),fileName:file.getName(),driveUrl:file.getUrl()};
}

function presentationEmptyState_(year){return {year:year,presentations:{english:{},international:{}},meetings:{official:{},cohort:{},friday:{}},oprNotes:{},colors:presentationDefaultColors_()}}
function presentationDefaultColors_(){return {'1':'#8fd2f2','2':'#efa45b','3':'#a486bc','4':'#173c61','5':'#d8d6d1'}}
function presentationNormalizeState_(value){
  const empty=presentationEmptyState_(new Date().getFullYear());if(!value||typeof value!=='object')return empty;
  return {year:Number(value.year)||empty.year,presentations:{english:value.presentations&&value.presentations.english||{},international:value.presentations&&value.presentations.international||{}},meetings:{official:value.meetings&&value.meetings.official||{},cohort:value.meetings&&value.meetings.cohort||{},friday:value.meetings&&value.meetings.friday||{}},oprNotes:value.oprNotes&&typeof value.oprNotes==='object'?value.oprNotes:{},colors:Object.assign(presentationDefaultColors_(),value.colors||{})};
}
function presentationValidDate_(value){if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;const p=value.split('-').map(Number),d=new Date(Date.UTC(p[0],p[1]-1,p[2]));return d.getUTCFullYear()===p[0]&&d.getUTCMonth()===p[1]-1&&d.getUTCDate()===p[2]}
function presentationDateDisplay_(value){const p=value.split('-');return Utilities.formatDate(new Date(Number(p[0]),Number(p[1])-1,Number(p[2]),12),PRESENTATION_ZONE_,'dd MMMM yyyy')}
function presentationTokenEquals_(a,b){if(a.length!==b.length)return false;let n=0;for(let i=0;i<a.length;i++)n|=a.charCodeAt(i)^b.charCodeAt(i);return n===0}
function presentationJson_(value){return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON)}
