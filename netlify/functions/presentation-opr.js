const {json,readBody,callAppsScript,validDate}=require('../presentation-common');
exports.handler=async event=>{
  if(event.httpMethod!=='POST')return json(405,{ok:false,error:'Kaedah tidak dibenarkan.'});
  try{
    const body=readBody(event,200000);
    if(!validDate(body.weekStart)||!validDate(body.weekEnd)||body.weekStart>body.weekEnd||!Array.isArray(body.days)||body.days.length!==5)return json(400,{ok:false,error:'Maklumat OPR mingguan tidak lengkap.'});
    const result=await callAppsScript('opr',{year:Number(body.year),weekStart:body.weekStart,weekEnd:body.weekEnd,days:body.days});
    if(typeof result.pdfBase64!=='string'||!result.pdfBase64.startsWith('JVBERi0')||result.pdfBase64.length>5800000)return json(502,{ok:false,error:'PDF OPR tidak sah atau melebihi had.'});
    return json(200,{ok:true,pdfBase64:result.pdfBase64,fileName:String(result.fileName||'OPR-Mingguan.pdf'),driveUrl:String(result.driveUrl||'')});
  }catch(error){return json(502,{ok:false,error:error.message||'OPR tidak dapat dijana.'})}
};
