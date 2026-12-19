const cards = document.querySelector("#cards"),
  notice = document.querySelector("#notice"),
  more = document.querySelector("#more");
let page = 1;
const seen = new Set();
const format = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  month: "short",
  day: "numeric",
  year: "numeric",
});
function appendCard(item) {
  if (seen.has(item.href)) return;
  const card = document.querySelector("#card").content.cloneNode(true);
  card.querySelector("small").textContent =
    format.format(new Date(item.date)) + "  ·  REEL " + item.ref;
  card.querySelector("h2").textContent = item.title;
  const img = card.querySelector("img");
  img.loading = seen.size ? "lazy" : "eager";
  img.onerror = () => {
    img.closest("figure").querySelector("figcaption").hidden = true;
    img.onerror = null;
    img.src = "/brand/NCSW-wordmark.svg";
    img.style = "background:white;object-fit:contain;padding:20%";
  };
  if (item.photo) img.src = "/directus/assets/" + item.photo;
  else img.onerror();
  card.querySelector("figcaption").hidden = !item.enhanced;
  const ask = card.querySelector(".ask");
  ask.href = item.href;
  ask.setAttribute("aria-label", "Ask about " + item.title + " · " + item.ref);
  card.querySelector(".watch").href = item.reel;
  cards.append(card);
  seen.add(item.href);
}
async function load() {
  more.disabled = true;
  try {
    const result = await fetch("/api/reels?page=" + page, {
      cache: "no-store",
      credentials: "omit",
    });
    if (!result.ok) throw Error();
    const data = await result.json();
    data.reels.forEach(appendCard);
    notice.textContent =
      seen.size || data.more ? "" : "No Reels are available right now.";
    more.hidden = !data.more;
    more.textContent = "Show older Reels";
    page++;
  } catch {
    notice.textContent = "We couldn’t load the videos. Please try again.";
    more.hidden = false;
    more.textContent = "Try again";
  } finally {
    more.disabled = false;
  }
}
more.onclick = load;
load();
