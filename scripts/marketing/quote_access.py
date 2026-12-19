"""Private order-scoped portal credentials and cross-process approval guard."""
from setup import get, post, f, fields

assert get("users/me")["status"] == "active"
tables = {
    "quote_access": fields(
        f("order_id","integer",required=True,unique=True),
        f("invite",required=True,unique=True,hidden=True),
        f("fingerprint",required=True,hidden=True),
        f("enabled","boolean","boolean",required=True,default=False,special=["cast-boolean"]),
        f("expires_at","timestamp","datetime",required=True),
        f("sent_at","timestamp","datetime"),
        *[f(k,hidden=True) for k in ("password_hash","session_hash")],
        *[f(k,"timestamp","datetime") for k in ("session_until","last_login")],
    ),
    "quote_locks": fields(f("order_id","integer",required=True,unique=True)),
}
assert not any(p["collection"] in (*tables,"orders","customers") for p in get("permissions?limit=-1"))
for table, cols in tables.items():
    if not any(c["collection"]==table for c in get("collections")):
        post("collections",dict(collection=table,schema={},fields=cols,
             meta=dict(hidden=True,accountability=None,icon="lock")))
    assert {f["field"] for f in cols} <= {f["field"] for f in get("fields/"+table)}
    assert get("fields/"+table+"/order_id")["schema"]["is_unique"]
if not any(x["field"]=="portal_approval" for x in get("fields/orders")):
    post("fields/orders",f("portal_approval","json","input-code",special=["cast-json"],readonly=True,
         note="Customer acceptance via the private portal. Amounts in cents."))
print("Verified private quote portal collections and order receipt field")
