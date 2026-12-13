function json(statusCode,body){return{statusCode,headers:{'Content-Type':'application/json','Cache-Control':'no-store'},body:JSON.stringify(body)}}
function validDate(value){if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;const d=new Date(`${value}T00:00:00Z`);return!Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===value}
function readBody(event,max=600000){if(!event.body||event.body.length>max)throw new Error('Permintaan kosong atau terlalu besar.');return JSON.parse(event.body)}
async function callAppsScript(action,payload={}){
  const url=process.env.PRESENTATION_APPS_SCRIPT_URL,token=process.env.PRESENTATION_SHARED_TOKEN;
  if(!url||!token)throw new Error('Tetapan Apps Script belum lengkap di Netlify.');
  const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,token,...payload})});
  const text=await response.text();let result;
  try{result=JSON.parse(text)}catch(_){throw new Error(`Apps Script memberikan jawapan bukan JSON (HTTP ${response.status}). Semak URL /exec dan deployment.`)}
  if(!response.ok||result.ok!==true)throw new Error(result.error||`Apps Script gagal (HTTP ${response.status}).`);
  return result;
}
module.exports = {json,validDate,readBody,callAppsScript};
