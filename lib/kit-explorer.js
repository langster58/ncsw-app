const engine = require("./garage-engine");
const { referenceId } = require("../public/design-spec");
const key = "topologies/wideband-ib-front/infinite-baffle";
async function catalog(db) {
  const [[g], versions] = await Promise.all([
    db(
      "GET",
      "items/builder_settings?fields=traits,reference_version&filter[target][_eq]=" +
        encodeURIComponent(key),
    ),
    db(
      "GET",
      "items/system_versions?fields=id,system,sub_stage.bass_installation&limit=-1&sort=id",
    ),
  ]);
  const e = engine(db);
  const ref = referenceId({ key, base: g.reference_version });
  // Compare catalog configurations only. Never pass these into a vehicle fit or checkout.
  const designs = [];
  for (const v of versions) {
    if (
      !g.traits.systems.includes(v.system) ||
      g.traits.alignment !== v.sub_stage?.bass_installation
    )
      continue;
    const d = await e.fetchPackageBySku(String(100000 + 100 * v.id));
    if (!d) continue;
    const parts = { mount: d.topology.replaceAll("-", " ") };
    for (const p of d.parts) {
      const label =
        d.price_breakdown.components.find(
          (c) => c.collection === p.part_collection && c.slug === p.part_slug,
        )?.name || p.part_slug;
      const value =
        (["subwoofer", "front_sub"].includes(p.role) || p.quantity > 1
          ? (p.quantity || 1) + " × "
          : "") + label;
      parts[p.role] = [parts[p.role], value].filter(Boolean).join(" + ");
    }
    designs.push({
      id: v.id,
      parts,
      price: d.price_total == null ? null : Math.round(d.price_total * 100),
    });
  }
  if (!designs.some((d) => d.id === ref.id)) throw Error("missing reference");
  return { ...ref, designs };
}
module.exports = { catalog };

// Offer the closest complete version for each alternative. Include all linked changes.
function menu(map, id, question) {
  const current =
    map.designs.find((d) => d.id === id) ||
    map.designs.find((d) => d.id === map.id);
  const diff = (d) =>
    Object.fromEntries(
      [...new Set([...Object.keys(current.parts), ...Object.keys(d.parts)])]
        .filter((k) => d.parts[k] !== current.parts[k])
        .map((k) => [k, d.parts[k] || null]),
    );
  const ranked = map.designs
    .map((d) => ({ d, changes: diff(d) }))
    .sort(
      (a, b) =>
        Object.keys(a.changes).length - Object.keys(b.changes).length ||
        Math.abs(a.d.price - current.price) -
          Math.abs(b.d.price - current.price),
    );
  const picks = new Set([map.id, current.id]);
  const seen = new Set();
  const named = Array.from(question.matchAll(/\bV(\d+)\b/gi), (m) =>
    Number(m[1]),
  ).slice(0, 5);
  for (const { d, changes } of ranked) {
    if (named.includes(d.id)) picks.add(d.id);
    for (const role of [
      "wideband",
      "front_sub",
      "subwoofer",
      "mount",
      "midbass",
      "tweeter",
    ]) {
      const value = role + ":" + changes[role];
      if (changes[role] && !seen.has(value)) {
        seen.add(value);
        picks.add(d.id);
      }
    }
  }
  const cheapest = ranked
    .filter((x) => x.d.price > 0)
    .sort((a, b) => a.d.price - b.d.price)[0];
  if (cheapest) picks.add(cheapest.d.id);
  return {
    current,
    reference: map.id,
    temporary: map.temporary,
    options: ranked
      .filter((x) => picks.has(x.d.id))
      .map(({ d, changes }) => ({ id: d.id, changes, price: d.price })),
  };
}
module.exports.menu = menu;

// Exact controls and common spoken commands should also work without inference.
function command(facts, q) {
  if (!facts) return;
  const match = q
    .trim()
    .match(
      /^(?:please )?(?:show me|try|preview|switch to|use|compare) (?:the )?(V\d+|Morel(?: widebands?)?|(?:two|one|1|2) (?:PRV )?front subs?(?: instead of (?:one|two))?)[.!?]*$/i,
    );
  if (!match) return;
  const target = match[1];
  const { options, current } = facts;
  const count = /^(two|2)/i.test(target) ? 2 : 1;
  const front = current.parts.front_sub?.replace(/^\d+/, String(count));
  const pick = options.find((o) => {
    const p = { ...current.parts, ...o.changes };
    if (/^V/i.test(target)) return o.id === Number(target.slice(1));
    if (/^Morel/i.test(target)) return /^Morel /i.test(p.wideband);
    return /PRV/i.test(target)
      ? p.front_sub?.startsWith(count + " × PRV ")
      : p.front_sub === front;
  });
  if (!pick)
    return {
      preview: null,
      answer:
        "I couldn’t match that request to an available version. Your comparison is unchanged.",
    };
  if (pick.id === current.id)
    return {
      preview: null,
      answer:
        "That choice is already on screen in V" +
        current.id +
        ". The E90 fit still needs review.",
    };
  return showChange(facts, pick);
}
function showChange(facts, pick) {
  const labels = {
    wideband: "Wideband",
    tweeter: "Tweeter",
    front_sub: "Front IB",
    subwoofer: "Rear IB",
    multichannel_amp: "Channel amps",
    mono_amp: "Mono amp",
    midbass: "Midbass",
    mount: "Mount",
    dsp: "DSP",
  };
  const entries = Object.entries(pick.changes);
  const changes = entries
    .map(
      ([k, v]) =>
        (labels[k] || k.replaceAll("_", " ")) + " → " + (v || "none listed"),
    )
    .join("\n");
  const same = entries.some(([k]) => k.endsWith("amp") || k === "dsp")
    ? ""
    : " The listed amps and DSP stay the same.";
  return {
    preview: pick.id,
    answer:
      "Here’s a preview of V" +
      pick.id +
      " compared with V" +
      facts.current.id +
      ".\n\n" +
      changes +
      "\n\n" +
      same.trim() +
      " Fit still needs Brett’s review. Choose Keep to use this version, or Discard to go back.",
  };
}
function respond(facts, reply) {
  const pick = facts?.options.find(
    (o) => o.id === reply.preview && o.id !== facts.current.id,
  );
  if (pick) return showChange(facts, pick);
  if (
    facts &&
    /shop[- ]verified|verified fit|confirmed fit|is (?:fully )?(?:verified|approved|confirmed)|will fit|guaranteed to fit|front luggage|i.ve (?:prepared|updated|changed|switched)/i.test(
      reply.answer,
    )
  )
    return {
      preview: null,
      answer:
        "The E90’s door midbass location is unresolved, so Brett needs to check fit before we can confirm this design. Would you like to compare a different version?",
    };
  return { preview: null, answer: reply.answer.slice(0, 1800) };
}
Object.assign(module.exports, { command, respond });
