export async function picker(root, read, onPick, crv = false) {
  const state = {};
  const names = ["year", "make", "model", "vehicle"];
  let revision = 0;
  root.replaceChildren();
  async function step(i) {
    const token = ++revision;
    const wrap = document.createElement("div");
    root.append(wrap);
    const label = document.createElement("label"),
      sel = document.createElement("select");
    const title = crv ? "Trim" : ["Year", "Make", "Model", "Trim and body"][i];
    label.textContent = title;
    sel.setAttribute("aria-label", title);
    sel.disabled = true;
    sel.add(new Option("Loading…", ""));
    wrap.append(label, sel);
    try {
      const { items } = await read({ ...state });
      if (token !== revision) return;
      sel.replaceChildren(
        new Option(
          items.length ? "Choose " + title.toLowerCase() : "No matches",
          "",
        ),
      );
      for (const item of items)
        sel.add(
          new Option(
            crv ? item.label.split(" · ")[0] : (item.label ?? item),
            item.id ?? item,
          ),
        );
      sel.disabled = false;
      sel.onchange = () => {
        ++revision;
        while (wrap.nextSibling) wrap.nextSibling.remove();
        for (const k of names.slice(i)) delete state[k];
        onPick(null);
        if (!sel.value) return;
        state[names[i]] = sel.value;
        if (i === 3) onPick(sel.value);
        else step(i + 1);
      };
    } catch {
      sel.replaceChildren(new Option("Unavailable. Reload to try again.", ""));
    }
  }
  if (crv) {
    Object.assign(state, { year: "2015", make: "Honda", model: "CR-V" });
    await step(3);
  } else await step(0);
}
