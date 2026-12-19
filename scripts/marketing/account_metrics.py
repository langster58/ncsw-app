"""Install private account-level daily snapshots independent of any publication."""
from setup import get,post,fields,f

if __name__ == '__main__':
    assert get('users/me')['status']=='active'
    key='social_account_metrics'
    specs=fields(
        f('snapshot_key',required=True,unique=True,hidden=True),
        f('channel',required=True),f('username',required=True),
        f('sample_day','date','datetime',True,note='Workshop day in America/New_York.'),
        f('window_start','timestamp','datetime',True),f('window_end','timestamp','datetime',True),
        *[f(name,'bigInteger',readonly=True,note='At sync time' if name in ('followers','media_count') else 'Trailing 24 hours. Missing values remain blank.') for name in
          ('followers','media_count','views','reach','profile_views','accounts_engaged','total_interactions')])
    if key not in {c['collection'] for c in get('collections')}:
        post('collections',dict(collection=key,schema={},meta=dict(icon='monitoring',display_template='{{username}} · {{sample_day}}',accountability='all'),fields=specs))
    current={c['field']:c for c in get('fields/'+key)}
    assert {f['field'] for f in specs}<=current.keys() and current['snapshot_key']['schema']['is_unique']
    print(key,'verified')
