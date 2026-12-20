const form = document.querySelector("form"),
  result = document.querySelector("#result"),
  button = form.querySelector("button");
function entry() {
  try {
    const e = JSON.parse(sessionStorage.getItem("ncsw.google.entry"));
    if (e && Date.now() - e.at >= 0 && Date.now() - e.at < 1800000)
      return e.path;
  } catch {}
  return null;
}
if (entry()) {
  const q = document.querySelector("#phrase");
  q.hidden = false;
  q.style.display = "block";
}
const id = crypto.randomUUID();
form.onsubmit = async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.contact.trim()) &&
    !/^\+?[\d ()-]{10,23}$/.test(data.contact.trim())
  ) {
    result.textContent = "Check your email or phone number.";
    return;
  }
  button.disabled = true;
  result.textContent = "Sending…";
  try {
    const r = await fetch("/api/enquire", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...data,
        catalog: new URLSearchParams(location.search).get("catalog"),
        example: new URLSearchParams(location.search).get("example"),
        work: new URLSearchParams(location.search).get("work"),
        id,
        landing: entry(),
      }),
    });
    if (!r.ok) throw Error();
    form.hidden = true;
    result.textContent =
      "Thank you. North Coast Soundworks received your enquiry.";
  } catch {
    button.disabled = false;
    result.textContent =
      "We couldn’t confirm delivery. Check the form and try again.";
  }
};

if(location.hash==="#kit"){
 try{
 const draft=JSON.parse(sessionStorage.getItem('kit-review'))
 if(draft&&Date.now()-draft.at<600000){
 form.elements.vehicle.value=draft.vehicle
 form.elements.message.value=draft.message
 sessionStorage.removeItem('kit-review')
 }
 }catch{}
}

if(!form.elements.vehicle.value&&location.hash!=="#kit")form.elements.vehicle.value=(new URLSearchParams(location.search).get("vehicle")||"").slice(0,100);
