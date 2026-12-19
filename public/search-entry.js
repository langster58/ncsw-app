// Same-tab attribution only. Store no referrer, query string, or customer identifier.
try {
  const key = "ncsw.google.entry",
    u = new URL(location.href),
    ref = document.referrer ? new URL(document.referrer) : null;
  if (
    [
      "gclid",
      "gbraid",
      "wbraid",
      "dclid",
      "msclkid",
      "gad_source",
      "utm_source",
      "utm_medium",
      "post",
    ].some((k) => u.searchParams.has(k)) ||
    (ref && ref.origin !== u.origin)
  )
    sessionStorage.removeItem(key);
  if (
    ref &&
    /^https:\/\/(www\.)?google\.(com|ca|co\.uk|com\.au|de|fr|co\.in)$/.test(
      ref.origin,
    ) &&
    ["/", "/search"].includes(ref.pathname) &&
    !Array.from(u.searchParams.keys()).some((k) =>
      /^(utm_|gad_|gclid|gbraid|wbraid|dclid|msclkid|post)/i.test(k),
    ) &&
    /^\/[a-z0-9/-]*$/i.test(u.pathname)
  ) {
    sessionStorage.setItem(
      key,
      JSON.stringify({ path: u.pathname, at: Date.now() }),
    );
  }
} catch {}
