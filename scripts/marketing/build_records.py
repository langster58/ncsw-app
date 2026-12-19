"""Run after installation-examples.py. Only files in the workshop folder are gated."""
from setup import example, fields, f, ref, choice, get, post, patch, uid

folder = uid('workshop-media')
name = 'build_records'
allowed = ('summary','service','photo','video','equipment','fabrication','wiring','tuning','measurements','service_history')
cols = fields(
    ref('example','{{title}}',unique=True),
    f('related_order','integer','select-dropdown-m2o', special=['m2o'],options=dict(template='Order #{{id}}'),note='Optional. Customer details stay on the order.'),
    *[f(k,'text','input-multiline') for k in [*allowed[4:],'private_notes','permission_note']],
    choice('publication_basis','unconfirmed owner_approved customer_approved withdrawn','unconfirmed'),
    f('customer_sections','json','select-multiple-checkbox',special=['cast-json'],options=dict(choices=[dict(text=k.replace('_',' ').title(),value=k) for k in allowed])),
    f('held_photo','uuid','file-image',special=['file'],readonly=True),
    f('held_video','uuid','file',special=['file'],readonly=True),
    f('reviewed_at','timestamp','datetime',readonly=True),
)
def migrate():
    assert get('users/me')['status']=='active'
    if not any(x['collection']==name for x in get('collections')):
        post('collections',dict(collection=name,schema={},meta=dict(icon='lock',display_template='{{example.title}}',accountability='all',note='Workshop-only. Review and publish through Workshop Studio.'),fields=cols))
    assert not any(x['collection']==name for x in get('permissions?limit=-1'))
    for k,t in [('example','installation_examples'),('related_order','orders'),('held_photo','directus_files'),('held_video','directus_files')]:
        if not any(x['field']==k for x in get('relations/'+name)):
            post('relations',dict(collection=name,field=k,related_collection=t,meta={},schema=dict(on_delete='RESTRICT')))
    if not get('folders?filter[id][_eq]='+folder):
        post('folders',dict(id=folder,name='Workshop • controlled media'))
    alternatives=[{'folder':{'_null':True}},{'folder':{'_neq':folder}}]
    for key in ['hero_image','video']:
        alias='workshop_'+key
        if not any(x['field']==alias for x in get('fields/directus_files')):
            post('fields/directus_files',dict(field=alias,type='alias',meta=dict(special=['o2m'],interface='list-o2m',hidden=True)))
        path='relations/installation_examples/'+key
        if get(path)['meta']['one_field']!=alias:
            assert get(path)['meta']['one_field'] is None
            patch(path,dict(meta=dict(one_field=alias)))
        alternatives.append({alias:{'_some':{'status':{'_eq':'published'}}}})
    public=next(x['id'] for x in get('policies') if x['name']=='$t:public_label')
    rule=next(x for x in get('permissions?limit=-1') if x['policy']==public and x['collection']=='directus_files' and x['action']=='read')
    target={'_or':alternatives}
    assert rule['permissions'] in (None,target)
    if rule['permissions'] is None:
        patch('permissions/'+str(rule['id']),dict(permissions=target))
    for key in ('hero_image','video'):
        path='fields/installation_examples/'+key
        options=get(path)['meta']['options'] or {}
        patch(path,dict(meta=dict(options={**options,'folder':folder},note='Use a unique file in Workshop • controlled media. Save new examples as drafts and review publication in Studio. Files elsewhere can be public.')))
    patch('fields/installation_examples/status',dict(meta=dict(note='Use Draft for new work. Publish or withdraw in Workshop Studio → Build record to record the permission and select media. Direct admin changes bypass that review.')))
    row=get('items/installation_examples/'+example)
    for key in ('hero_image','video'):
        fid=row[key]
        if fid in ('efa6168d-bfdc-4f24-9a7b-cbb0d16f8868','a54127eb-8d34-4c1b-8ef4-9c6cd6bdb25a') and get('files/'+fid)['folder'] is None:
            patch('files/'+fid,dict(folder=folder))
    if not get('items/'+name+'?filter[example][_eq]='+example):
        assert row['status']=='published' and row['hero_image']=='efa6168d-bfdc-4f24-9a7b-cbb0d16f8868' and row['video']=='a54127eb-8d34-4c1b-8ef4-9c6cd6bdb25a'
        post('items/'+name,dict(example=example,publication_basis='owner_approved',permission_note='Workshop owner approved the enhanced still and short video for this installation example. No customer release recorded.',customer_sections=['summary','service','photo'],equipment='Audiofrog tweeter',private_notes='Five original workshop photographs remain on the studio Mac.'))
    print(folder)
if __name__=='__main__':migrate()
