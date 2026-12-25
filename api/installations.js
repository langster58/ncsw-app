const { pages, examples } = require("../lib/installations");
const site = "https://northcoastsoundworks.com";
const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const image = (p, lazy = false) =>
  p.photo
    ? `<figure><img ${lazy ? 'loading="lazy"' : 'fetchpriority="high"'} src="${p.photo}" alt="${esc(p.title)}">${p.enhanced ? "<figcaption>Digitally enhanced photograph</figcaption>" : ""}</figure>`
    : "";
function price(p) {
  if (p.price == null) return "Ask for pricing";
  return Number(p.price) === 0
    ? "Included in applicable packages"
    : "+" +
        Number(p.price).toLocaleString("en-US", {
          style: "currency",
          currency: "USD",
          maximumFractionDigits: 2,
        });
}
function mount(p, rows) {
  const nav = rows
    .filter((x) => x.works)
    .map(
      (x) =>
        `<a href="${x.path}" ${x.slug === p.slug ? 'aria-current="page"' : ""}>${esc(x.title)}</a>`,
    )
    .join("");
  return `<nav aria-label="Tweeter mounting options">${nav}</nav>
 <section class="intro"><small>TWEETER MOUNTING &nbsp; / &nbsp; CLEVELAND, OH</small><h1>${esc(p.title)}</h1>
 <p>${esc(p.summary)}</p><strong>${esc(price(p))}</strong></section>
 ${
   p.works
     .map(
       (
         w,
         i,
       ) => `<article id="work-${w.id}">${w.photo ? `<div>${image(w, i > 0)}</div>` : ""}
 <section><small>WORKSHOP INSTALLATION ${String(i + 1).padStart(2, "0")}</small>
 ${w.title === p.title ? "" : `<h2>${esc(w.title)}</h2>`}<p>${esc(w.summary)}</p>
 ${w.video ? `<video controls playsinline preload="metadata" aria-label="${esc(w.title)}" src="${w.video}"></video>` : ""}
 <a class="ask" href="/enquire?work=${p.slug}&amp;example=${w.id}">Ask about this installation →</a></section></article>`,
     )
     .join("") ||
   `<a class="ask" href="/enquire?work=${p.slug}">Ask about ${esc(p.title)} →</a>`
 }`;
}
function html(rows, p) {
  const title =
    (p
      ? [p.title, p.category].filter(Boolean).join(" · ")
      : "Car audio installations") +
    " | North Coast Soundworks · Cleveland, OH";
  const description = p
    ? p.summary.replace(/\s+/g, " ").slice(0, 180)
    : "Explore car audio installations by North Coast Soundworks in Cleveland, Ohio. See the mounting details and ask about options for your vehicle.";
  const canonical = site + (p?.path || "/installations");
  const schema = {
    "@context": "https://schema.org",
    "@type": p && !p.works ? "WebPage" : "CollectionPage",
    url: canonical,
    name: title,
    description,
    ...(p?.photo ? { image: site + p.photo } : {}),
    publisher: {
      "@type": "Organization",
      name: "North Coast Soundworks",
      url: site,
    },
  };
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
 <title>${esc(title)}</title><link rel="canonical" href="${canonical}"><meta name="description" content="${esc(description)}">
 <meta property="og:type" content="website"><meta property="og:url" content="${canonical}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}">${p?.photo ? `<meta property="og:image" content="${site + p.photo}">` : ""}
 <script type="application/ld+json">${JSON.stringify(schema).replaceAll("<", "\\u003c")}</script>
 <script src="/search-entry.js"></script><link rel="stylesheet" href="/studio-info.css"><link rel="stylesheet" href="/installations.css"><script type="module" src="/kit.mjs"></script></head>
 <body><main><header><a href="/"><img src="/brand/NCSW-wordmark.svg" alt="North Coast Soundworks"></a><a href="/installations">Installation gallery</a></header>
 ${
   p?.works
     ? mount(p, rows)
     : p
       ? `<article><div>${image(p)}</div><section><small>CLEVELAND, OH${p.category || p.service ? " &nbsp; / &nbsp; " + esc(p.category || p.service) : ""}</small><h1>${esc(p.title)}</h1><p>${esc(p.summary)}</p>
 <a class="ask" href="/enquire?work=${p.slug}">Ask about this installation →</a></section></article>
 ${p.video ? `<h2>Workshop video</h2><video controls playsinline preload="metadata" aria-label="${esc(p.title)}" src="${p.video}"></video>` : ""}`
       : `<h1>Car audio installations</h1><p>From the North Coast Soundworks workshop in Cleveland, Ohio</p><div class="grid">${rows.map((x) => `<a href="${x.path}">${image(x, true)}${x.category ? "<small>" + esc(x.category) + "</small>" : ""}<h2>${esc(x.title)} →</h2>${x.works ? `<p>${esc(x.summary)}</p><strong>${esc(price(x))}</strong>` : ""}</a>`).join("") || "No installations are currently on display."}</div>`
 }
 <footer><a href="/catalog">System and component catalog</a><a href="/packages">Explore audio packages</a><a href="/enquire">Ask about your vehicle</a></footer></main></body></html>`;
}
module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (!["GET", "HEAD"].includes(req.method)) return res.status(405).end();
  const { view, work } = req.query;
  if (view === "examples") {
    res.setHeader("X-Robots-Tag", "noindex");
    try {
      return res.status(200).json({ data: await examples() });
    } catch {
      return res.status(503).end();
    }
  }
  if (!["map", "list", "detail"].includes(view) || (view === "detail" && !work))
    return res.status(404).end();
  try {
    const rows = await pages();
    const selected = rows.find((p) => p.slug === work);
    if (view === "map") {
      const paths = [
        "/",
        "/packages",
        "/article",
        "/modeler",
        "/installations",
        "/catalog",
        ...Object.keys(require("../lib/catalog").groups).map(
          (c) => "/catalog/" + c.replaceAll("_", "-"),
        ),
        ...(await require("../lib/catalog-context").read("systems")).map(
          (r) => "/catalog/systems/" + r.id,
        ),
        ...rows.map((p) => p.path),
      ];
      // A temporary modeler outage must not remove existing URLs from the sitemap.
      const boxes = require("../lib/enclosure-pages");
      try {
        const simulations = await boxes.load();
        if (simulations.length) paths.push(boxes.base, ...simulations.map(p => p.path));
      } catch {
        console.warn("Enclosure simulations unavailable for sitemap");
      }
      const { path } = require("../lib/catalog");
      for (const row of await examples())
        for (const key of row.catalog_targets) {
          const url = path(key);
          if (url && !paths.includes(url) && !url.startsWith("/installations/"))
            paths.push(url);
        }
      res.setHeader("Content-Type", "application/xml; charset=utf-8");
      return res
        .status(200)
        .end(
          `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths.map((path) => "<url><loc>" + site + path + "</loc></url>").join("\n")}\n</urlset>`,
        );
    }
    if (view === "detail" && !selected)
      return res.status(404).end("Installation unavailable");
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    if (!rows.length) res.setHeader("X-Robots-Tag", "noindex");
    return res.status(200).end(html(rows, view === "detail" ? selected : null));
  } catch {
    res.setHeader("Retry-After", "300");
    return res.status(503).end("Temporarily unavailable");
  }
};
