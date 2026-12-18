"""Public write-only tracking. Only accept activity for approved, active posts."""
from setup import *
guard=r"""
module.exports = function(data) {
 const b=data.$trigger.body;
 const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
 if(!b || typeof b.post!=='string'||!uuid.test(b.post)||typeof b.visit!=='string'||!uuid.test(b.visit)||b.company)throw Error('Invalid request');
 return {post:b.post,visit:b.visit};
}
"""
build=r"""
module.exports = function(data) {
 const post=data.posts[0], b=data.$trigger.body;
 if(!post||post.id!==b.post||!['ready','published'].includes(post.status)||post.content.status!=='approved'||post.content.example.status!=='published')throw Error('Unavailable');
 const visit=data.visits[0];
 if(visit&&visit.publication!==b.post)throw Error('Invalid visit');
 if(!LEAD) return visit?[]:[{id:b.visit,publication:b.post}];
 if(!visit)throw Error('Missing visit');
 const clean=(val,n)=>{if(typeof val!=='string'||!val.trim()||val.length>n||/[{}]/.test(val))throw Error('Invalid fields');return val.trim()};
 const contact=clean(b.contact,160);
 if(!/^[^ @]+@[^ @]+\.[^ @]+$/.test(contact)&&!/^\+?[\d .()-]{7,24}$/.test(contact))throw Error('Invalid contact');
 return [{visit:b.visit,publication:b.post,vehicle:clean(b.vehicle,120),contact:contact,message:b.message?clean(b.message,800):null,source:'link',status:'new'}];
}
"""
def flow(action):
    lead=action=='enquiry'
    fid=uid('capture-'+action)
    obj=dict(name='Workshop '+action,icon='ads_click',status='inactive',trigger='webhook',accountability=None,options={'method':'POST','async':False,'return':'result','cache':False})
    if not any(f['id']==fid for f in get('flows?fields=id')):post('flows',dict(id=fid,**obj))
    else:patch('flows/'+fid,obj)
    def read(collection,fields,key):
        return dict(collection=collection,permissions='$full',emitEvents=False,query=dict(fields=fields,filter={'id':{'_eq':'{{input.'+key+'}}'}},limit=1))
    steps=[
      ('input','exec',dict(code=guard)),
      ('posts','item-read',read('social_publications',['id','status','content.status','content.example.status','content.example.id'],'post')),
      ('visits','item-read',read('marketing_visits',['id','publication'],'visit')),
      ('validated','exec',dict(code=build.replace('LEAD','true' if lead else 'false'))),
      ('record','item-create',dict(collection='marketing_enquiries' if lead else 'marketing_visits',payload='{{validated}}',permissions='$full',emitEvents=False)),
      ('result','exec',dict(code='module.exports=function(d){return {ok:true,example:d.posts[0].content.example.id}}'))]
    existing={r['key']:r['id'] for r in get('operations?filter[flow][_eq]='+fid+'&fields=key,id')}
    nxt=None
    for i,(key,typ,options) in reversed(list(enumerate(steps))):
        item=dict(name=key.capitalize(),key=key,type=typ,options=options,flow=fid,position_x=19+i*19,position_y=1,resolve=nxt)
        nxt=(patch('operations/'+existing[key],item) if key in existing else post('operations',item))['id']
    patch('flows/'+fid,dict(operation=nxt,status='active'))
    print(action,fid,flush=True)
if __name__=='__main__':
    assert get('users/me')['status']=='active'
    for a in ['visit','enquiry']:flow(a)
