// One active session per enrolled gateway. No operator commands or tuning data.
const {createHash}=require('node:crypto')
const publisher='df6f628d12b754a43d37593f80de670fb4c5f95f9a07fbd2489a69cd8ee48847'
const digest=s=>createHash('sha256').update(s).digest('hex')
const windows='2dcc64f71b25c52bfa65becb59e9902c7ddd4e19725a34128bc105acb860b9bb'
const key='ncsw-helix-status-v1'
const states=['disconnected','unverified','not-visible','ambiguous','dialog','unavailable']
module.exports=async function handler(req,res){
  res.setHeader('Cache-Control','private, no-store')
  res.setHeader('Vercel-CDN-Cache-Control','no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  const fail=(status=403)=>res.status(status).json({available:false})
  if(req.method!=='POST'||req.headers['content-type']!=='application/json'||!(+req.headers['content-length']<=3000))return fail(400)
  const auth=req.headers.authorization||''
  if(!/^Bearer [a-f0-9]{32,64}$/.test(auth))return fail()
  const id=digest(auth.slice(7))
  const body=req.body
  if(!body||typeof body!=='object')return fail(400)
  try{
    const {getCache}=require('@vercel/functions')
    const cache=getCache()
    if(id===publisher||id===windows){
      const slot=id===windows?key+'-windows':key
      if(body.op==='stop'){
        await cache.delete(slot)
        return res.json({stopped:true})
      }
      if(body.op!=='publish'||!states.includes(body.state)||!(/^[a-f0-9]{64}$/.test(body.viewer))||!Number.isSafeInteger(body.until)||body.until<=Date.now()||body.until>Date.now()+905000)return fail(400)
      const fields={}
      for(const k of ['usb','model','version','rate','inputs','outputs','aco']){
        const v=body.fields?.[k]
        if(typeof v==='string'&&v.length<=100)fields[k]=v
      }
      const at=Date.now()
      await cache.set(slot,{viewer:body.viewer,state:body.state,fields,at,until:body.until},{ttl:25})
      return res.json({at})
    }
    if(body.op!=='read'||Object.keys(body).length!==1||auth.length!==39)return fail()
    let row=await cache.get(key+'-windows')
    const direct=row?.viewer===id
    if(!direct)row=await cache.get(key)
    if(!row||row.viewer!==id||Date.now()>=Math.min(row.at+25000,row.until))return fail()
    return res.json({state:row.state,fields:row.fields,at:row.at,until:row.until,writeEnabled:false,...direct?{gateway:'Windows direct'}:{}})
  }catch{return fail(503)}
}
