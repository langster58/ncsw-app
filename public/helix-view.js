const form=document.querySelector('form'),input=form.querySelector('input'),list=document.querySelector('dl'),out=document.querySelector('output'),leave=document.querySelector('#leave')
const labels={disconnected:'USB disconnected or demo selected',unverified:'Physical connection unverified',dialog:'Check the PC-Tool dialog','not-visible':'PC-Tool is not visible',ambiguous:'Multiple PC-Tool windows',unavailable:'Status unavailable'}
let generation=0,timer,expiry
function reset(msg){
  generation++
  clearTimeout(timer)
  clearTimeout(expiry)
  list.replaceChildren()
  out.textContent=msg
  form.hidden=false
  leave.hidden=true
}
async function poll(code,n){
  if(n!==generation)return
  try{
    const r=await fetch('/api/helix',{method:'POST',credentials:'omit',redirect:'error',headers:{Authorization:'Bearer '+code,'Content-Type':'application/json'},body:'{"op":"read"}',signal:AbortSignal.timeout(7000)})
    if(!r.ok)throw Error()
    const data=await r.json()
    if(n!==generation)return
    const remaining=Math.min(data.at+25000,data.until)-Date.now()
    if(!(remaining>0&&remaining<=30000)||data.writeEnabled!==false)throw Error()
    out.textContent=labels[data.state]||'Unknown'
    list.replaceChildren()
    for(const [name,value] of Object.entries({'Gateway':data.gateway||'Shop Mac','Last update':new Date(data.at).toLocaleTimeString(),...data.fields,'Session ends':new Date(data.until).toLocaleTimeString()})){
      const a=document.createElement('dt'),b=document.createElement('dd')
      a.textContent=name
      b.textContent=value
      list.append(a,b)
    }
    clearTimeout(expiry)
    expiry=setTimeout(()=>reset('Reading expired. Reconnect for fresh status.'),remaining)
    timer=setTimeout(()=>poll(code,n),6000)
  }catch{if(n===generation)reset('Check the code and confirm sharing is active on the Mac.')}
}
form.onsubmit=e=>{
  e.preventDefault()
  const code=input.value
  input.value=''
  form.hidden=true
  leave.hidden=false
  out.textContent='Checking the shop laptop…'
  poll(code,++generation)
}
leave.onclick=()=>reset('Disconnected')
window.addEventListener('pagehide',()=>reset('Disconnected'))
document.addEventListener('visibilitychange',()=>{if(document.hidden&&!leave.hidden)reset('Disconnected')})
const edit=document.querySelector('#edit'),workspace=document.querySelector('#workspace')
edit.onclick=()=>{
  if(!workspace.hasAttribute('src'))workspace.src='/helix-draft'
  workspace.hidden=!workspace.hidden
  document.body.classList.toggle('editing',!workspace.hidden)
  edit.textContent=workspace.hidden?'Open draft tuner':'Hide draft tuner'
  if(!workspace.hidden)workspace.scrollIntoView({block:'nearest'})
}
