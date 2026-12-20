const { randomUUID } = require("node:crypto");
function clean(raw, limit = 24) {
  if (
    !raw ||
    !Array.isArray(raw.turns) ||
    raw.turns.length > limit ||
    typeof raw.brief !== "string" ||
    raw.brief.length > 600
  )
    return null;
  const turns = [];
  for (const t of raw.turns) {
    if (
      !t ||
      typeof t.question !== "string" ||
      !t.question.trim() ||
      t.question.length > 700 ||
      typeof t.answer !== "string" ||
      t.answer.length > 1800
    )
      return null;
    turns.push({ question: t.question, answer: t.answer });
  }
  return {
    turns,
    brief: raw.brief,
    ...(Number.isSafeInteger(raw.version) && raw.version > 0
      ? { version: raw.version }
      : {}),
  };
}
async function garageThread(db, customer, a) {
  const error = (error) => ({ error });
  if (
    !Number.isSafeInteger(customer) ||
    customer < 1 ||
    !Number.isSafeInteger(a?.car) ||
    a.car < 1 ||
    !["load", "save", "clear"].includes(a.task)
  )
    return error("Choose your E90.");
  const [car] = await db(
    "GET",
    "items/garage_cars?fields=id,customer,vehicle&filter[id][_eq]=" +
      a.car +
      "&filter[customer][_eq]=" +
      customer,
  );
  if (car?.id !== a.car || car.customer !== customer || car.vehicle !== 3482)
    return error("This conversation requires the matching E90 in your Garage.");
  const code = "kit-" + customer + "-" + car.id;
  const [old] = await db(
    "GET",
    "items/garage_advisor_threads?fields=id,customer,garage_car,revision,conversation&filter[code][_eq]=" +
      code,
  );
  if (old && (old.customer !== customer || old.garage_car !== car.id))
    return error("Conversation unavailable.");
  if (a.task === "load")
    return {
      revision: old?.revision || null,
      conversation: old ? clean(old.conversation) : null,
    };
  if ((old?.revision || null) !== a.revision)
    return error("Your Garage changed. Close Kit and reopen before saving.");
  if (a.task === "clear") {
    if (old) await db("DELETE", "items/garage_advisor_threads/" + old.id);
    return { revision: null };
  }
  const conversation = clean(a.conversation);
  if (!conversation?.turns.length) return error("Start a conversation first.");
  const revision = randomUUID();
  await db(
    old ? "PATCH" : "POST",
    "items/garage_advisor_threads" + (old ? "/" + old.id : "") + "?fields=id",
    { code, garage_car: car.id, customer, conversation, revision },
  );
  return { revision };
}
module.exports = { clean, garageThread };

// A customer brief can only contain words supplied by the owner, never inferred consent.
function ownerBrief(previous, question) {
  const clean = (s) => s.trim().replace(/\s+/g, " ");
  const last = clean(question);
  if (!last || previous.includes(last)) return previous;
  const full = [previous.trim(), last].filter(Boolean).join("\n");
  if (full.length <= 600) return full;
  // Keep previously edited notes intact rather than truncating a condition or negation.
  return previous;
}
module.exports.ownerBrief = ownerBrief;
