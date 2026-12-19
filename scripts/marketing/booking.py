"""Private installation availability and order payment state."""
from setup import get, post, f

assert get("users/me")["status"] == "active"
assert not any(p["collection"] in ("orders", "customers") for p in get("permissions?limit=-1"))
additions = [
    f("appointment_reply","json","input-code",special=["cast-json"],readonly=True,note="Confirmation or request to change a workshop-assigned drop-off."),
    f("deposit_cents","integer",readonly=True,note="Deposit required in USD cents, credited toward the total."),
    f("deposit_checkout","json","input-code",special=["cast-json"],readonly=True,hidden=True),
    f("deposit_receipt","json","input-code",special=["cast-json"],readonly=True,note="Provider-confirmed deposit. Separate from final revenue."),
    f("install_arrival",readonly=True,note="Cleveland local time, HH:mm"),
    f("reserved_day","date","datetime",unique=True,readonly=True,hidden=True,note="Prevents two bookings for the same installation day."),
]
existing = {x["field"] for x in get("fields/orders")}
for field in additions:
    if field["field"] not in existing:
        post("fields/orders",field)
assert get("fields/orders/reserved_day")["schema"]["is_unique"]
print("Verified private booking and deposit fields")
