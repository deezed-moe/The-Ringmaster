(() => {
  const $ = id => document.getElementById(id);
  const languages = ['BAHASA CINA KOMUNIKASI','BAHASA JEPUN','BAHASA JERMAN','BAHASA ARAB [A]','BAHASA ARAB [B]'];
  const englishClassNames = ['AL-BATANI','AL-FARABI','AL-FARGHANI','AL-KHAWARIZMI','AL-ZAHRAWI'];
  const english = [];
  const international = [];
  for (let form = 5; form >= 1; form--) {
    englishClassNames.forEach((name,index) => english.push({id:`en-${form}-${index+1}`,form,label:`${form} ${name}`}));
    languages.forEach((name,index) => international.push({id:`intl-${form}-${index+1}`,form,label:`${name} (TINGKATAN ${form})`}));
  }
  const categories = [
    {id:'official',label:'PERHIMPUNAN RASMI',day:0},
    {id:'cohort',label:'PERHIMPUNAN KOHORT',day:1},
    {id:'english',label:'BAHASA INGGERIS',day:2},
    {id:'international',label:'BAHASA ANTARABANGSA',day:3},
    {id:'friday',label:'PERHIMPUNAN RUMAH/ZILALUL QURAN',day:4}
  ];
  const weekdays = ['ISNIN','SELASA','RABU','KHAMIS','JUMAAT'];
  const DEFAULT_COLORS = {1:'#8fd2f2',2:'#efa45b',3:'#a486bc',4:'#173c61',5:'#d8d6d1'};
  const freshData = year => ({year,presentations:{english:{},international:{}},meetings:{official:{},cohort:{},friday:{}},oprNotes:{},colors:{...DEFAULT_COLORS}});
  const currentYear = new Date().getFullYear();
  let data = freshData(currentYear);
  let connected = false;
  let connectionError = '';
  let saveTimer;
  let colorDraft = null;
  let legacyData = null;
  try { legacyData = JSON.parse(localStorage.getItem('smstj-presentation-tracker-v1')); } catch (_) {}
  function normalizeState(value) {
    const result = value && typeof value === 'object' ? value : freshData(currentYear);
    result.year = Number(result.year) || currentYear;
    result.presentations ||= {english:{},international:{}};
    result.presentations.english ||= {};
    result.presentations.international ||= {};
    result.meetings ||= {official:{},cohort:{},friday:{}};
    result.meetings.official ||= {};
    result.meetings.cohort ||= {};
    result.meetings.friday ||= {};
    result.oprNotes ||= {};
    result.colors = {...DEFAULT_COLORS,...(result.colors || {})};
    return result;
  }
  let activeTab = 'official';
  const defaultDate = (date) => {
    const d = new Date(date.getFullYear(),date.getMonth(),date.getDate());
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  };
  const localToday = () => defaultDate(new Date());
  const upperCase = value => value.toLocaleUpperCase('ms-MY');
  const readText = field => upperCase(field.value.trim());
  function uppercaseInput(event) {
    const field=event.target;
    if (event.isComposing || !field.matches('input[type="text"], textarea')) return;
    const original=field.value;
    const uppercase=upperCase(original);
    if (uppercase===original) return;
    const start=upperCase(original.slice(0,field.selectionStart)).length;
    const end=upperCase(original.slice(0,field.selectionEnd)).length;
    const direction=field.selectionDirection;
    field.value=uppercase;
    field.setSelectionRange(start,end,direction);
  }
  async function api(path, options = {}) {
    const response = await fetch(`/.netlify/functions/${path}`,{cache:'no-store',...options,headers:{'Content-Type':'application/json',...(options.headers||{})}});
    const text = await response.text();
    let result;
    try { result=JSON.parse(text); } catch (_) {
      if(response.status===404)throw new Error(`Fungsi ${path} tidak ditemui pada deploy ini (HTTP 404).`);
      throw new Error(`Fungsi ${path} memberikan jawapan bukan JSON (HTTP ${response.status}).`);
    }
    if (!response.ok || result.ok === false) throw new Error(result.error || `Permintaan gagal (HTTP ${response.status}).`);
    return result;
  }
  async function saveData() {
    if (!connected) {
      $('sync-status').textContent=connectionError?`Google Sheets belum tersambung: ${connectionError}`:'Sambungan ke Google Sheets belum selesai. Cuba sebentar lagi.';
      return false;
    }
    $('sync-status').textContent='Menyimpan ke Google Sheets…';
    try { await api('presentation-save',{method:'POST',body:JSON.stringify({state:data})});$('sync-status').textContent='Disimpan ke Google Sheets.';return true; }
    catch(error){$('sync-status').textContent=error.message;return false;}
  }
  function queueSave() {
    clearTimeout(saveTimer);
    saveTimer=setTimeout(()=>saveData(),500);
  }
  function escapeHtml(value) { return String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
  function hexRgb(hex) { const value=String(hex||'').replace('#',''); if(!/^[0-9a-f]{6}$/i.test(value))return [255,255,255];return [parseInt(value.slice(0,2),16),parseInt(value.slice(2,4),16),parseInt(value.slice(4,6),16)]; }
  function shade(hex,factor=.65) { return '#'+hexRgb(hex).map(v=>Math.round(v*factor).toString(16).padStart(2,'0')).join(''); }
  function textFor(hex) { const [r,g,b]=hexRgb(hex).map(v=>v/255);const luminance=.2126*r+.7152*g+.0722*b;return luminance<.42?'#ffffff':'#2b1b12'; }
  function applyColors() {
    applyColorValues(data.colors);
  }
  function applyColorValues(colors) {
    Object.entries(colors).forEach(([form,color])=>{
      const accent=(form==='4'||form==='5')?'#d34352':shade(color,.62);
      document.documentElement.style.setProperty(`--duty-bg-${form}`,color);
      document.documentElement.style.setProperty(`--duty-text-${form}`,textFor(color));
      document.documentElement.style.setProperty(`--duty-accent-${form}`,accent);
    });
  }
  function renderColorSettings(initialColors=data.colors) {
    colorDraft={...initialColors};
    $('batch-colors').innerHTML=[5,4,3,2,1].map(form=>`<label class="batch-color-row"><span class="batch-color-label"><b>TINGKATAN ${form}</b><small>${form===4||form===5?'Aksen merah':'Warna utama'}</small></span><input class="batch-color-input" data-form="${form}" type="color" value="${escapeHtml(colorDraft[form])}" aria-label="Pilih warna Tingkatan ${form}"><span class="batch-color-swatch" style="background:${escapeHtml(colorDraft[form])}"></span></label>`).join('');
    $('new-year').value=Number(data.year)+1;
    $('batch-colors').querySelectorAll('.batch-color-input').forEach(input=>input.addEventListener('input',()=>{
      const form=input.dataset.form;
      colorDraft[form]=input.value;
      input.nextElementSibling.style.background=input.value;
      applyColorValues(colorDraft);renderSchedule();
    }));
  }
  function displayDate(value) {
    if (!value) return 'Tarikh belum ditetapkan';
    const [y,m,d]=value.split('-').map(Number);
    return new Intl.DateTimeFormat('ms-MY',{day:'2-digit',month:'short',year:'numeric'}).format(new Date(y,m-1,d,12));
  }
  function mondayFor(dateString) {
    const d = dateString ? new Date(`${dateString}T12:00:00`) : new Date();
    const day = d.getDay();
    d.setDate(d.getDate() - (day === 0 ? 6 : day - 1));
    d.setHours(12,0,0,0);
    return d;
  }
  function weekDates() {
    const monday = mondayFor($('week-picker').value);
    return Array.from({length:5},(_,i)=>{const d=new Date(monday);d.setDate(d.getDate()+i);return defaultDate(d);});
  }
  function weekKey() { return weekDates()[0]; }
  function entriesForWeek(categoryId,date) {
    if (categoryId === 'english' || categoryId === 'international') {
      const list = categoryId === 'english' ? english : international;
      return list.filter(item=>data.presentations[categoryId][item.id]?.date === date).map(item=>({label:item.label,summary:data.presentations[categoryId][item.id]?.summary || '',place:data.presentations[categoryId][item.id]?.place || ''}));
    }
    const entry = data.meetings[categoryId]?.[date];
    return entry ? [{label:categoryId==='friday'?(entry.type || 'PERHIMPUNAN JUMAAT'):categories.find(c=>c.id===categoryId).label,summary:entry.summary || '',place:entry.place || ''}] : [];
  }
  function updateOverview() {
    const englishDone = english.filter(item=>data.presentations.english[item.id]?.done).length;
    const intlDone = international.filter(item=>data.presentations.international[item.id]?.done).length;
    $('english-progress').textContent = `${englishDone} / 25 selesai`;
    $('international-progress').textContent = `${intlDone} / 25 selesai`;
    $('english-bar').style.width = `${englishDone*4}%`;
    $('international-bar').style.width = `${intlDone*4}%`;
    $('done-total').textContent = englishDone + intlDone;
  }
  function renderMeeting(category) {
    const dates = weekDates();
    const date = dates[category.day];
    const current = data.meetings[category.id]?.[date] || {};
    const friday = category.id === 'friday';
    $('category-count').textContent = 'RINGKASAN MINGGUAN';
    $('category-content').innerHTML = `<article class="assembly-entry">
      <div class="entry-label"><h4>${escapeHtml(category.label)}</h4><span class="saved-hint">${current.summary ? 'RINGKASAN DISIMPAN' : 'BELUM ADA RINGKASAN'}</span></div>
      ${friday?`<div class="friday-options"><label class="done-toggle"><input type="checkbox" name="friday-type" value="PERHIMPUNAN RUMAH" ${(current.types||[current.type]).includes('PERHIMPUNAN RUMAH')?'checked':''}> PERHIMPUNAN RUMAH</label><label class="done-toggle"><input type="checkbox" name="friday-type" value="ZILALUL QURAN" ${(current.types||[current.type]).includes('ZILALUL QURAN')?'checked':''}> ZILALUL QURAN</label></div>`:''}
      <div class="entry-fields"><label>TARIKH<input id="meeting-date" type="date" value="${date}"></label><label>TEMPAT<input id="meeting-place" type="text" maxlength="120" value="${escapeHtml(current.place || '')}" placeholder="Lokasi perhimpunan"></label><label class="summary-field">RINGKASAN PEMBENTANGAN<textarea id="meeting-summary" maxlength="2000" placeholder="Tulis ringkasan majlis ini...">${escapeHtml(current.summary || '')}</textarea></label></div>
      <div class="save-row"><button id="save-meeting" class="save-button" type="button">SIMPAN RINGKASAN</button><span id="meeting-saved" class="saved-hint"></span></div>
    </article>`;
    $('save-meeting').addEventListener('click',async()=>{
      const selectedDate=$('meeting-date').value;
      if (!selectedDate) { $('meeting-saved').textContent='Pilih tarikh perhimpunan.';return; }
      const types=friday?[...document.querySelectorAll('input[name="friday-type"]:checked')].map(input=>input.value):[];
      const type=friday?(types.length?types.join(' / '):'PERHIMPUNAN RUMAH'):'';
      data.meetings[category.id][selectedDate]={type,types,place:readText($('meeting-place')),summary:readText($('meeting-summary'))};
      const saved=await saveData();$('meeting-saved').textContent=saved?'DISIMPAN':'BELUM DISIMPAN';renderAll();
    });
  }
  function renderPresentations(categoryId) {
    const list = categoryId==='english'?english:international;
    const totalDone = list.filter(item=>data.presentations[categoryId][item.id]?.done).length;
    $('category-count').textContent = `${totalDone} / 25 SELESAI`;
    const content=[];
    let lastForm=0;
    list.forEach((item,index)=>{
      if(item.form!==lastForm){lastForm=item.form;content.push(`<div class="form-divider">TINGKATAN ${item.form}</div>`);}
      const current=data.presentations[categoryId][item.id]||{};
      content.push(`<article class="presentation-row" data-id="${item.id}">
        <div class="presentation-meta"><span class="presentation-number">${String(index+1).padStart(2,'0')} / 25</span><h4>${escapeHtml(item.label)}</h4><small>${current.done?'RINGKASAN TELAH DIREKOD':'CATAT JIKA TELAH BERTUGAS'}</small></div>
        <div class="presentation-fields-wrap"><div class="presentation-side"><label class="done-toggle"><input class="presentation-done" type="checkbox" ${current.done?'checked':''}> TANDAKAN SELESAI</label></div><div class="presentation-fields"><label>TARIKH<input class="presentation-date" type="date" value="${escapeHtml(current.date||'')}"></label><label>TEMPAT<input class="presentation-place" type="text" maxlength="120" value="${escapeHtml(current.place||'')}" placeholder="Lokasi pembentangan"></label><label class="summary-field">RINGKASAN PEMBENTANGAN<textarea class="presentation-summary" maxlength="2000" placeholder="Tulis ringkasan di sini...">${escapeHtml(current.summary||'')}</textarea></label></div><div class="save-row"><button class="save-presentation save-button" type="button">SIMPAN RINGKASAN</button><span class="saved-hint save-hint"></span></div></div>
      </article>`);
    });
    $('category-content').innerHTML=`<p class="assembly-empty">Status, tarikh dan ringkasan disimpan untuk setiap kelas secara berasingan.</p><div class="presentation-list">${content.join('')}</div>`;
    $('category-content').querySelectorAll('.presentation-row').forEach((row,index)=>row.querySelector('.save-presentation').addEventListener('click',async()=>{
      const item=list[index];
      const date=row.querySelector('.presentation-date').value;
      const done=row.querySelector('.presentation-done').checked;
      const summary=readText(row.querySelector('.presentation-summary'));
      if(done && !date){row.querySelector('.save-hint').textContent='Pilih tarikh pembentangan.';return;}
      data.presentations[categoryId][item.id]={done,date,place:readText(row.querySelector('.presentation-place')),summary};
      const saved=await saveData();row.querySelector('.save-hint').textContent=saved?'DISIMPAN':'BELUM DISIMPAN';updateOverview();renderSchedule();
      const mark=row.querySelector('.presentation-meta small');if(mark)mark.textContent=done?'RINGKASAN TELAH DIREKOD':'CATAT JIKA TELAH BERTUGAS';
      $('category-count').textContent=`${list.filter(p=>data.presentations[categoryId][p.id]?.done).length} / 25 SELESAI`;
    }));
  }
  function renderCategory() {
    const category=categories.find(c=>c.id===activeTab);
    $('category-title').textContent=category.label;
    if(activeTab==='english'||activeTab==='international')renderPresentations(activeTab);else renderMeeting(category);
  }
  function dutyForWeek(categoryId,dayDate) {
    const list=categoryId==='english'?english:international;
    const assigned=list.filter(item=>data.presentations[categoryId][item.id]?.date===dayDate);
    if(assigned.length)return {label:assigned.map(item=>item.label).join(', '),form:assigned[0].form,assigned:true};
    const next=list.find(item=>!data.presentations[categoryId][item.id]?.done);
    return next?{label:`Belum direkod · giliran seterusnya: ${next.label}`,form:next.form,assigned:false}:{label:'Semua pembentangan selesai',form:0,assigned:false};
  }
  function renderSchedule() {
    const dates=weekDates();
    const html=categories.map(category=>{
      const date=dates[category.day];
      const entries=entriesForWeek(category.id,date);
      const summaries=entries.filter(item=>item.summary).map(item=>`${item.label}: ${item.summary}`).join('\n');
      let duty='';
        let formClass='';
        if(category.id==='english'||category.id==='international') {
          const dutyInfo=dutyForWeek(category.id,date);
          duty=`<p class="duty">BERTUGAS: ${escapeHtml(dutyInfo.label)}</p>`;
          if(dutyInfo.form)formClass=`form-duty-${dutyInfo.form}`;
        }
        const fridayMeeting=data.meetings.friday[date];
        const fridayType=fridayMeeting?.types?.length?fridayMeeting.types.join(' / '):fridayMeeting?.type;
        const name=category.id==='friday'?(fridayType||category.label):category.label;
        return `<article class="schedule-card ${summaries?'':'missing'} ${formClass}"><span class="weekday">${weekdays[category.day]}</span><h3>${escapeHtml(name)}</h3><time>${displayDate(date)}</time>${duty}<p class="summary">${summaries?escapeHtml(summaries):'Ringkasan belum direkodkan untuk minggu ini.'}</p></article>`;
    }).join('');
    $('weekly-schedule').innerHTML=html;
  }
  function renderAll(){updateOverview();renderCategory();renderSchedule();}
  function openOpr() {
    const dates=weekDates();
    $('opr-week-label').textContent=`MINGGU BERMULA ${displayDate(dates[0])} HINGGA ${displayDate(dates[4])}`;
    const items=categories.map((category,index)=>{
      const date=dates[index];
      const entries=entriesForWeek(category.id,date);
      const summary=entries.filter(entry=>entry.summary).map(entry=>`${entry.label}: ${entry.summary}`).join('\n');
      const missing=!summary||entries.some(entry=>!entry.summary);
      const dutyInfo=(category.id==='english'||category.id==='international')?dutyForWeek(category.id,date):null;
      const duty=dutyInfo?.label||'';
      const fridayMeeting=data.meetings.friday[date];
      const fridayType=fridayMeeting?.types?.length?fridayMeeting.types.join(' / '):fridayMeeting?.type;
      const title=category.id==='friday'?(fridayType||category.label):category.label;
      const fallback=data.oprNotes[weekKey()]?.[category.id]||'';
      return `<article class="opr-day" data-opr-category="${category.id}"><h3>${weekdays[index]} · ${escapeHtml(title)}</h3><span class="day-date">${displayDate(date)}${duty?` · ${escapeHtml(duty)}`:''}</span>${summary?`<p class="day-detail">${escapeHtml(summary)}</p>`:'<p class="day-detail empty-week-note">Tiada ringkasan pembentangan untuk kategori ini pada minggu yang dipilih.</p>'}${missing?`<label class="missing-note">CATATAN / SEBAB TIADA PEMBENTANGAN<textarea class="opr-note" data-note-category="${category.id}" placeholder="Contoh: 5 AL-KHAWARIZMI tidak bertugas kerana peperiksaan pertengahan tahun">${escapeHtml(fallback)}</textarea></label>`:''}</article>`;
    }).join('');
    $('opr-days').innerHTML=items;
    $('opr-message').textContent='';
    $('opr-modal').hidden=false;
    document.body.classList.add('modal-open');
  }
  async function printOpr() {
    const dates=weekDates();
    const notes={};
    document.querySelectorAll('.opr-note').forEach(area=>{notes[area.dataset.noteCategory]=readText(area);});
    data.oprNotes[weekKey()]=notes;await saveData();
    const dayRows=categories.map((category,index)=>{
      const date=dates[index];const entries=entriesForWeek(category.id,date);
      const summary=entries.filter(entry=>entry.summary).map(entry=>`${entry.label}: ${entry.summary}`).join('\n');
      const title=category.id==='friday'?(data.meetings.friday[date]?.type||category.label):category.label;
      const dutyInfo=(category.id==='english'||category.id==='international')?dutyForWeek(category.id,date):null;
      const duty=dutyInfo?.label||'';
      const detail=[summary,notes[category.id]?'CATATAN: '+notes[category.id]:''].filter(Boolean).join('\n')||'Tiada catatan direkodkan.';
      return `<section><div class="day">${weekdays[index]} · ${escapeHtml(title)}</div><div class="date">${displayDate(date)}${duty?' · BERTUGAS: '+escapeHtml(duty):''}</div><p>${escapeHtml(detail).replace(/\n/g,'<br>')}</p></section>`;
    }).join('');
    const printWindow=window.open('','_blank');
    if(!printWindow){$('opr-message').textContent='Benarkan pop-up untuk halaman ini, kemudian jana OPR semula.';return;}
    printWindow.document.write(`<!doctype html><html lang="ms"><head><meta charset="utf-8"><title>OPR Mingguan SMSTJ</title><style>body{font:12px Arial,sans-serif;color:#28170e;margin:34px}h1{font:700 24px Georgia,serif;color:#6b2d0d;margin:0}h2{font-size:13px;margin:5px 0 20px;color:#8a451d}.meta{margin:0 0 20px;color:#555}section{padding:10px 0;border-top:1px solid #b89c7d;break-inside:avoid}.day{font:bold 14px Georgia,serif;color:#542611}.date{margin-top:4px;color:#6d5a4b;font-size:10px}p{line-height:1.5;white-space:normal;margin:7px 0 0}@page{margin:16mm}</style></head><body><h1>OPR PERHIMPUNAN MINGGUAN</h1><h2>SEKOLAH MENENGAH SAINS TUANKU JAAFAR</h2><p class="meta">MINGGU ${displayDate(dates[0])} — ${displayDate(dates[4])}</p>${dayRows}</body></html>`);
    printWindow.document.close();printWindow.focus();printWindow.print();
  }
  function collectOprData() {
    const dates=weekDates();
    const notes={};
    document.querySelectorAll('.opr-note').forEach(area=>{notes[area.dataset.noteCategory]=readText(area);});
    data.oprNotes[weekKey()]=notes;
    return categories.map((category,index)=>{
      const date=dates[index];
      const entries=entriesForWeek(category.id,date);
      const summary=entries.filter(entry=>entry.summary).map(entry=>`${entry.label}: ${entry.summary}${entry.place?` — ${entry.place}`:''}`).join('\n');
      const dutyInfo=(category.id==='english'||category.id==='international')?dutyForWeek(category.id,date):null;
      const meeting=data.meetings.friday[date];
      const fridayType=meeting?.types?.length?meeting.types.join(' / '):meeting?.type;
      const missing=!summary||entries.some(entry=>!entry.summary);
      return {day:weekdays[index],category:category.id,title:category.id==='friday'?(fridayType||category.label):category.label,date,duty:dutyInfo?.label||'',summary,note:missing?notes[category.id]||'':''};
    });
  }
  async function saveOprToDrive() {
    const button=$('save-opr-drive');
    button.disabled=true;button.textContent='MENYIMPAN OPR…';$('opr-message').textContent='';
    try {
      const days=collectOprData();
      if(!await saveData())throw new Error(`OPR belum disimpan ke Google Drive. ${$('sync-status').textContent}`);
      const result=await api('presentation-opr',{method:'POST',body:JSON.stringify({year:data.year,weekStart:weekDates()[0],weekEnd:weekDates()[4],days})});
      const binary=atob(result.pdfBase64);const bytes=new Uint8Array(binary.length);
      for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
      const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
      const link=document.createElement('a');link.href=url;link.download=result.fileName;link.click();setTimeout(()=>URL.revokeObjectURL(url),1200);
      $('opr-message').textContent=`PDF disimpan di Google Drive dan dimuat turun: ${result.fileName}`;
      $('sync-status').textContent=`OPR disimpan di Drive: ${result.fileName}`;
    } catch(error) {$('opr-message').textContent=error.message;}
    finally {button.disabled=false;button.innerHTML='SIMPAN KE DRIVE &amp; MUAT TURUN PDF →';}
  }
  async function loadFromSheets() {
    $('sync-status').textContent='Menyambung ke Google Sheets…';
    try {
      const response=await api('presentation-state');
      connected=true;
      const remote=normalizeState(response.state);
      const remoteIsEmpty=!Object.keys(remote.presentations.english).length&&!Object.keys(remote.presentations.international).length&&!Object.values(remote.meetings).some(rows=>Object.keys(rows).length)&&!Object.keys(remote.oprNotes).length;
      const legacyHasData=legacyData&&(Object.keys(legacyData.presentations?.english||{}).length||Object.keys(legacyData.presentations?.international||{}).length||Object.values(legacyData.meetings||{}).some(rows=>Object.keys(rows||{}).length)||Object.keys(legacyData.oprNotes||{}).length);
      if(remoteIsEmpty&&legacyHasData){data=normalizeState(legacyData);if(!await saveData())throw new Error('Rekod lama belum berjaya dipindahkan. Cuba muat semula selepas menyemak sambungan.');localStorage.removeItem('smstj-presentation-tracker-v1');$('sync-status').textContent='Rekod lama dipindahkan ke Google Sheets.';}
      else {data=remote;$('sync-status').textContent='Disambungkan ke Google Sheets.';}
      applyColors();renderAll();
    } catch(error) {
      connected=false;
      connectionError=error.message;
      $('sync-status').textContent=`Belum tersambung: ${error.message}`;
      applyColors();renderAll();
    }
  }
  $('week-picker').value=localToday();
  document.addEventListener('input',uppercaseInput,true);
  document.addEventListener('compositionend',uppercaseInput,true);
  $('week-picker').addEventListener('change',()=>{renderSchedule();if(!$('opr-modal').hidden)openOpr();});
  document.querySelector('.tabs').addEventListener('click',event=>{const tab=event.target.closest('[data-tab]');if(!tab)return;activeTab=tab.dataset.tab;document.querySelectorAll('.tab').forEach(button=>button.classList.toggle('active',button===tab));renderCategory();});
  $('generate-opr').addEventListener('click',openOpr);
  $('close-opr').addEventListener('click',()=>{$('opr-modal').hidden=true;document.body.classList.remove('modal-open');});
  $('cancel-opr').addEventListener('click',()=>{$('opr-modal').hidden=true;document.body.classList.remove('modal-open');});
  $('print-opr').addEventListener('click',printOpr);
  $('save-opr-drive').addEventListener('click',saveOprToDrive);
  function saveOprNote(event) {
    const node=event.target;
    if(event.isComposing||!node.matches('.opr-note'))return;
    data.oprNotes[weekKey()]||={};
    data.oprNotes[weekKey()][node.dataset.noteCategory]=node.value;
    clearTimeout(saveTimer);
    saveTimer=setTimeout(()=>saveData(),600);
  }
  $('opr-days').addEventListener('input',saveOprNote);
  $('opr-days').addEventListener('compositionend',saveOprNote);
  $('open-settings').addEventListener('click',()=>{renderColorSettings();$('settings-message').textContent='';$('settings-modal').hidden=false;document.body.classList.add('modal-open');});
  const closeSettings=()=>{$('settings-modal').hidden=true;document.body.classList.remove('modal-open');applyColors();renderSchedule();};
  $('close-settings').addEventListener('click',closeSettings);
  $('save-colors').addEventListener('click',async()=>{const original={...data.colors};data.colors={...colorDraft};if(await saveData())$('settings-message').textContent='Warna tingkatan berjaya disimpan.';else{data.colors=original;applyColors();$('settings-message').textContent='Warna belum disimpan. Semak sambungan Sheets.';}});
  $('default-colors').addEventListener('click',()=>{renderColorSettings(DEFAULT_COLORS);applyColorValues(colorDraft);renderSchedule();});
  $('reset-year').addEventListener('click',async()=>{
    const newYear=Number($('new-year').value);
    if(!Number.isInteger(newYear)||newYear<2020||newYear>2100){$('settings-message').textContent='Masukkan tahun baharu yang sah.';return;}
    if(!connected){$('settings-message').textContent='Sambungkan Google Sheets dan Drive sebelum mengarkib atau mengosongkan data.';return;}
    if(!window.confirm(`Arkibkan semua rekod tahun ${data.year} ke Google Drive dan mulakan tahun ${newYear}? Warna pilihan akan dikekalkan.`))return;
    const button=$('reset-year');button.disabled=true;button.textContent='MENGARKIB…';
    try {
      const originalColors={...data.colors};data.colors={...colorDraft};
      if(!await saveData()){data.colors=originalColors;throw new Error('Tidak dapat menyimpan warna semasa ke Google Sheets.');}
      const response=await api('presentation-reset',{method:'POST',body:JSON.stringify({newYear})});
      data=normalizeState(response.state);applyColors();renderAll();renderColorSettings();
      $('settings-message').textContent=`Rekod berjaya dikosongkan. Arkib Drive: ${response.archiveFileName}`;
      $('sync-status').textContent=`Tahun ${newYear} bermula; rekod lama diarkibkan di Drive.`;
    } catch(error){$('settings-message').textContent=error.message;}
    finally{button.disabled=false;button.innerHTML='ARKIB &amp; KOSONGKAN REKOD →';}
  });
  $('settings-modal').addEventListener('click',event=>{if(event.target===$('settings-modal'))closeSettings();});
  renderAll();
  loadFromSheets();
})();
