"""Private order-level shipment. No public files or carrier QR codes."""
from setup import get, post, f
assert get("users/me")["status"] == "active"
assert not any(p["collection"] in ("orders", "customers") for p in get("permissions?limit=-1"))
if not any(x["field"] == "shipment" for x in get("fields/orders")):
    post("fields/orders", f("shipment","json","input-code",special=["cast-json"],readonly=True,hidden=True,note="Private US destination, packed dimensions, Pirate Ship export and tracking."))
assert get("fields/orders/shipment")["type"] == "json"
print("Verified private orders.shipment")
