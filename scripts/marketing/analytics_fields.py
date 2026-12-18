"""Add source and freshness metadata, never platform secrets."""
from setup import get,post,f
fields={
 'publication_metrics':[
 f('source',note='Blank for older manual readings. API rows name the platform.'),
 f('view_metric',note='Platform-specific view definition.'),
 f('media_key',note='Native video identifier.'),
 *[f(name,'bigInteger',options={'min':0}) for name in ('likes','comments','shares','saves')]],
 'social_publications':[
 f('analytics_checked','timestamp','datetime',readonly=True),
 f('analytics_result',readonly=True,note='Last API check. Unavailable metrics stay blank.'),
 f('analytics_synced','timestamp','datetime',readonly=True)]}
if __name__=='__main__':
 assert get('users/me')['status']=='active'
 for name,specs in fields.items():
    current={v['field'] for v in get('fields/'+name)}
    for spec in specs:
        if spec['field'] not in current:post('fields/'+name,spec)
    assert {v['field'] for v in specs}<={v['field'] for v in get('fields/'+name)}
    print(name,'verified')
