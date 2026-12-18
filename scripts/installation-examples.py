"""Add the Directus fabrication form. Does not publish content or modify prices."""
from pathlib import Path
import json,subprocess
api=str(Path(__file__).with_name('directus-api.sh'))
def call(method,path,body=None):
    args=[api,method,'/'+path]
    if body is not None: args+=['--data-binary',json.dumps(body)]
    raw=subprocess.check_output(args)
    return json.loads(raw)['data'] if raw else None
def get(path):return call('GET',path)
def post(path,obj):return call('POST',path,obj)
def field(name,kind,interface,**kwargs):
    schema=kwargs.pop('schema',{})
    return dict(field=name,type=kind,meta=dict(interface=interface,**kwargs),schema=schema)
name='installation_examples'
fields=[
 field('id','uuid','input',special=['uuid'],hidden=True,readonly=True,schema=dict(is_primary_key=True,is_nullable=False)),
 field('status','string','select-dropdown',required=True,schema=dict(default_value='draft',is_nullable=False),options=dict(choices=[dict(text=s.title(),value=s) for s in ('draft','published','archived')]),note='Draft appears in Workshop Studio. Published examples also appear on the website and in the tweeter selector.'),
 field('title','string','input',required=True,schema=dict(is_nullable=False),note='One heading for the website, configurator and Studio draft.'),
 field('summary','text','input-multiline',required=True,schema=dict(is_nullable=False),note='Describe the work for customers. This also supplies the initial social caption.'),
 field('install_type','uuid','select-dropdown-m2o',special=['m2o'],options=dict(template='{{title}}',filter={'parent_category':{'_eq':'tweeters'}}),note='Choose the service once. Pricing comes from Installation Types. Blank means price on request.'),
 field('hero_image','uuid','file-image',special=['file'],note='Choose a public detail photo. Files are publicly accessible even on drafts.'),
 field('enhanced','boolean','boolean',special=['cast-boolean'],schema=dict(default_value=False),note='Label the hero as an enhanced image.'),
 field('video','uuid','file',special=['file'],note='Optional public workshop video.'),
 field('sort','integer','input',hidden=True),
 field('date_updated','timestamp','datetime',special=['date-updated'],readonly=True,hidden=True)]
def migrate():
    assert get('users/me')['status']=='active'
    if name not in [c['collection'] for c in get('collections')]:
        post('collections',dict(collection=name,meta=dict(icon='photo_library',note='A-pillar fabrication examples for the website, configurator and Workshop Studio.',display_template='{{title}}',sort_field='sort',archive_field='status',archive_value='archived',unarchive_value='draft'),schema={},fields=fields))
    found={f['field'] for f in get('fields/'+name)}
    assert found=={f['field'] for f in fields}, found
    existing={(x['field'],x['related_collection']) for x in get('relations') if x['collection']==name}
    for k,v in [('install_type','install_types'),('hero_image','directus_files'),('video','directus_files')]:
        if (k,v) not in existing:
            post('relations',dict(collection=name,field=k,related_collection=v,meta=dict(),schema=dict(on_delete='SET NULL')))
    public=next(x['id'] for x in get('policies') if x['name']=='$t:public_label')
    if not any(x['policy']==public and x['collection']==name for x in get('permissions?limit=-1')):
        post('permissions',dict(policy=public,collection=name,action='read',permissions={'status':{'_eq':'published'}},fields=[f['field'] for f in fields if f['field']!='date_updated']))
    print('Installed',name)
if __name__=='__main__':migrate()
