const {json,readBody,callAppsScript}=require('../presentation-common');
exports.handler=async event=>{
  if(event.httpMethod!=='POST')return json(405,{ok:false,error:'Kaedah tidak dibenarkan.'});
  try{const body=readBody(event);if(!body.state||typeof body.state!=='object')return json(400,{ok:false,error:'Data rekod tidak sah.'});return json(200,await callAppsScript('save',{state:body.state}))}
  catch(error){return json(502,{ok:false,error:error.message||'Rekod tidak dapat disimpan.'})}
};
