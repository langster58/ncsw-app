"""Optional per-production allocation. Camera settings and footage stay local."""
from setup import get,post,cost

if __name__ == "__main__":
    assert get('users/me')['status']=='active'
    endpoint='fields/marketing_content'
    if 'capture_cost' not in {f['field'] for f in get(endpoint)}:
        post(endpoint,cost('capture_cost','USD allocated to this production for camera equipment and storage. Blank excludes this optional allocation.'))
    assert get(endpoint+'/capture_cost')['type']=='decimal'
