"""Add private marketing records and one optional source per existing order.
Run from app with python3 scripts/marketing/setup.py. No credentials in source.
"""
import json,subprocess,uuid
from pathlib import Path
api=str(Path(__file__).resolve().parents[1]/'directus-api.sh')
example='157c31d9-88d4-46b6-b611-cf7f6a34a739'
def call(method,path,body=None):
    args=[api,method,'/'+path]
    if body is not None: args+=['--data-binary',json.dumps(body)]
    result=subprocess.run(args,capture_output=True)
    if result.returncode:raise RuntimeError(method,path,result.stdout[:350])
    return json.loads(result.stdout)['data'] if result.stdout else None
def get(path):return call('GET',path)
def post(path,obj):return call('POST',path,obj)
def patch(path,obj):return call('PATCH',path,obj)
def uid(s):return str(uuid.uuid5(uuid.UUID(example),s))
def f(field,typ='string',interface='input',required=False,unique=False,default=None,note=None,**meta):
    schema=dict(is_nullable=not required)
    if unique:schema['is_unique']=True
    if default is not None:schema['default_value']=default
    if typ=='decimal':schema.update(numeric_precision=14,numeric_scale=2)
    if field=='id':schema['is_primary_key']=True
    return dict(field=field,type=typ,schema=schema,meta=dict(interface=interface,required=required,note=note,**meta))
def choice(k,values,default=None):return f(k,'string','select-dropdown',True,default=default,options=dict(choices=[dict(text=v.replace('_',' ').title(),value=v) for v in values.split()]))
def ref(k,template,required=True,unique=False,**kw):return f(k,'uuid','select-dropdown-m2o',required,unique,special=['m2o'],options=dict(template=template),**kw)
def cost(k,note):return f(k,'decimal',note=note,options=dict(min=0,step=0.01))
def fields(*rest):
    return [f('id','uuid',required=True,special=['uuid'],readonly=True,hidden=True),*rest,
      f('date_created','timestamp','datetime',special=['date-created'],readonly=True),
      f('date_updated','timestamp','datetime',special=['date-updated'],readonly=True)]
collections={
 'marketing_content':('movie','{{example.title}}',fields(ref('example','{{title}}',unique=True),f('title',note='Optional social override. Studio otherwise reads the installation title.'),f('caption','text','input-multiline',note='Blank inherits the installation summary.'),choice('status','draft approved','draft'),f('production_minutes','integer',options={'min':0}),cost('hourly_rate','USD per production hour. Blank means unknown.'))),
 'social_publications':('share','{{channel}} · {{content.example.title}}',fields(ref('content','{{example.title}}'),choice('channel','instagram youtube tiktok facebook'),choice('status','draft ready published paused','draft'),f('tracking_url','text','input',readonly=True,note='Use this link when posting. Ready and published links accept enquiries.'),f('post_url','text','input',note='Paste the actual platform URL after posting.'),f('published_at','timestamp','datetime'))),
 'publication_metrics':('monitoring','{{publication.channel}} · {{date_created}}',fields(ref('publication','{{channel}} · {{content.example.title}}'),f('views','bigInteger',options={'min':0}),f('watch_seconds','bigInteger',options={'min':0}),cost('spend','Cumulative USD. Enter zero for organic distribution. Latest snapshot replaces prior totals.'))),
 'marketing_visits':('ads_click','{{publication.channel}} · {{date_created}}',fields(ref('publication','{{channel}} · {{content.example.title}}'))),
 'marketing_enquiries':('forum','{{vehicle}} · {{publication.channel}} · {{date_created}}',fields(ref('publication','{{channel}} · {{content.example.title}}'),ref('visit','{{id}}',False,True),choice('source','link phone message in_person','link'),choice('status','new qualified lost spam','new'),f('vehicle',required=True),f('contact',note='Private email or telephone for this enquiry only.'),f('message','text','input-multiline'),cost('job_cost','Actual parts and labour cost in USD. Blank if unknown.')))}
relations=[('marketing_content','example','installation_examples'),('social_publications','content','marketing_content'),('publication_metrics','publication','social_publications'),('marketing_visits','publication','social_publications'),('marketing_enquiries','publication','social_publications'),('marketing_enquiries','visit','marketing_visits'),('orders','marketing_enquiry','marketing_enquiries')]
def setup():
    assert get('users/me')['status']=='active'
    current={c['collection'] for c in get('collections')}
    for key,(icon,display,cols) in collections.items():
        if key not in current:
            post('collections',dict(collection=key,schema={},meta=dict(icon=icon,display_template=display,accountability=None if key in ['marketing_visits','marketing_enquiries'] else 'all'),fields=cols))
        assert {c['field'] for c in cols}<={c['field'] for c in get('fields/'+key)}
        print(key,flush=True)
    if not any(c['field']=='marketing_enquiry' for c in get('fields/orders')):
        post('fields/orders',ref('marketing_enquiry','{{vehicle}} · {{publication.channel}} · {{date_created}}',False,True,note='Choose the enquiry that generated this order. Leave blank if unknown. Only completed orders contribute final revenue.'))
    found={(x['collection'],x['field'],x['related_collection']) for x in get('relations')}
    for k,c,t in relations:
        if (k,c,t) not in found:post('relations',dict(collection=k,field=c,related_collection=t,meta={},schema=dict(on_delete='RESTRICT')))
    assert not any(x['collection'] in collections for x in get('permissions?limit=-1'))
    def seed(k,key,obj):
        id=uid(key)
        if not get('items/'+k+'?filter[id][_eq]='+id+'&fields=id'):post('items/'+k,dict(id=id,**obj))
        return id
    content=seed('marketing_content','content',dict(example=example))
    for channel in ['instagram','youtube','tiktok','facebook']:
        link='https://northcoastsoundworks.com/workshop?post='+uid(channel)+'&utm_source='+channel+'&utm_medium=organic_social&utm_campaign='+example
        print(channel,seed('social_publications',channel,dict(content=content,channel=channel,tracking_url=link)))
if __name__=='__main__':setup()
