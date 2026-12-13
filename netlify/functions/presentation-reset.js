const {json,readBody,callAppsScript}=require('../presentation-common');
exports.handler=async event=>{
  if(event.httpMethod!=='POST')return json(405,{ok:false,error:'Kaedah tidak dibenarkan.'});
  try{const body=readBody(event,5000);const newYear=Number(body.newYear);if(!Number.isInteger(newYear)||newYear<2020||newYear>2100)return json(400,{ok:false,error:'Tahun baharu tidak sah.'});return json(200,await callAppsScript('reset',{newYear}))}
  catch(error){return json(502,{ok:false,error:error.message||'Rekod tidak dapat diarkibkan.'})}
};
