"""Private, revocable credentials. No public permissions or password history."""
from setup import f, ref, get, post, fields

name = 'portal_access'
cols = fields(
    ref('build', '{{example.title}}', unique=True),
    f('invite', required=True, unique=True, readonly=True),
    f('enabled', 'boolean', 'boolean', required=True, default=False, special=['cast-boolean']),
    f('password_hash', hidden=True, readonly=True),
    f('session_hash', hidden=True, readonly=True),
    f('session_until', 'timestamp', 'datetime', readonly=True),
    f('last_login', 'timestamp', 'datetime', readonly=True),
    f('expires_at', 'timestamp', 'datetime', required=True, readonly=True),
)

def migrate():
    assert get('users/me')['status'] == 'active'
    if not any(x['collection'] == name for x in get('collections')):
        post('collections', dict(collection=name, schema={}, fields=cols, meta=dict(
            icon='vpn_key', display_template='{{build.example.title}}', accountability=None,
            note='Manage passwords and expiry from Workshop Studio. Disable to immediately stop access.')))
    assert {x['field'] for x in cols} <= {x['field'] for x in get('fields/'+name)}
    assert not any(x['collection'] == name for x in get('permissions?limit=-1'))
    if not get('relations/'+name):
        post('relations', dict(collection=name,field='build',related_collection='build_records',
                               meta={},schema=dict(on_delete='CASCADE')))
    assert get('relations/'+name+'/build')['related_collection']=='build_records'
    print('Portal access schema verified')

if __name__ == '__main__':
    migrate()
