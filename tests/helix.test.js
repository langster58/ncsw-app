const assert=require('node:assert/strict'),test=require('node:test'),vm=require('node:vm'),fs=require('node:fs'),crypto=require('node:crypto')
test('Only the shop can publish. Reads require a current code and exclude other data.',async()=>{
 const pub='a'.repeat(64),code='b'.repeat(32),hash=s=>crypto.createHash('sha256').update(s).digest('hex')
 const mod={},cache=new Map()
 const pc='c'.repeat(64),pcCode='e'.repeat(32)
 vm.runInNewContext(fs.readFileSync(__dirname+'/../api/helix.js','utf8').replace(/const windows='[a-f0-9]+'/,"const windows='"+hash(pc)+"'").replace(/const publisher='[a-f0-9]+'/,"const publisher='"+hash(pub)+"'"),{module:mod,require:k=>k==='node:crypto'?crypto:{getCache:()=>cache}})
 async function call(token,body){
   const res={setHeader(){},status(s){this.s=s;return this},json(data){return [this.s||200,data]}}
   return mod.exports({method:'POST',headers:{authorization:'Bearer '+token,'content-length':'200','content-type':'application/json'},body},res)
 }
 const read={op:'read'},post={op:'publish',state:'disconnected',fields:{usb:'Disconnected',secret:'omit'},viewer:hash(code),until:Date.now()+90000}
 assert.equal((await call(code,post))[0],403)
 assert.equal((await call(pub,post))[0],200)
 assert.equal((await call('d'.repeat(32),read))[0],403)
 assert.equal((await call(code,{op:'apply'}))[0],403)
 const [,row]=await call(code,read)
 assert.equal(row.fields.usb,'Disconnected')
 assert.equal(row.fields.secret,undefined)
 assert.equal(row.writeEnabled,false)
 ;[...cache.values()][0].at-=30000
 assert.equal((await call(code,read))[0],403)
 await call(pub,post)
 await call(pc,{...post,viewer:hash(pcCode)})
 assert.equal((await call(code,read))[1].gateway,undefined)
 await call(pub,{op:'stop'})
 assert.equal((await call(code,read))[0],403)
 assert.equal((await call(pcCode,read))[1].gateway,'Windows direct')
 await call(pc,{op:'stop'})
 assert.equal((await call(pcCode,read))[0],403)
})
