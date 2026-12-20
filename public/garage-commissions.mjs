export async function openCommission(root, car, request) {
  const add = (parent, tag, text) => {
    const e = document.createElement(tag);
    if (text) e.textContent = text;
    parent.append(e);
    return e;
  };
  const select = (form, label, values) => {
    const l = add(form, "label", label),
      s = add(l, "select");
    for (const [value, title] of Object.entries(values))
      s.add(new Option(title, value));
    return s;
  };
  async function call(task, body = {}) {
    const res = await request("commission", { task, ...body, car });
    if (res.status === 401) throw Error("Sign in again to continue.");
    const data = await res.json();
    if (!res.ok) throw Error(data.error || "Refresh to check request status.");
    return data;
  }
  function submit(form, text, task, payload) {
    const label = add(
      form,
      "label",
      task === "request"
        ? "Goals or constraints (optional)"
        : "What did you notice? (optional)",
    );
    const notes = add(label, "textarea");
    notes.maxLength = 700;
    notes.rows = 2;
    const button = add(form, "button", text),
      msg = add(form, "p");
    msg.role = "status";
    form.onsubmit = async (e) => {
      e.preventDefault();
      button.disabled = true;
      msg.textContent = "Saving…";
      try {
        await call(task, { ...payload(), notes: notes.value });
        await draw(
          task === "request"
            ? "Request received. You haven’t committed to a purchase."
            : "Fit observation submitted for review.",
        );
      } catch (e) {
        msg.textContent = e.message;
        button.disabled = false;
      }
    };
  }
  async function draw(message) {
    const { items } = await call("list");
    root.replaceChildren();
    root.className = "pillarWork";
    if (message) add(root, "p", message).role = "status";
    add(root, "h3", "BMW E90 · A-pillar post mount");
    add(
      root,
      "p",
      "Start with one pillar and an Eminence SD28 tweeter. No system purchase required. We’ll review your request and send a separate private quote for approval. Drivers and installation are excluded unless quoted.",
    );
    const reload = add(root, "button", "Refresh requests");
    reload.onclick = () => draw().catch((e) => add(root, "p", e.message));
    for (const i of items) {
      const box = add(root, "section");
      add(box, "h3", i.driver + " · " + i.side + " pillar");
      add(
        box,
        "p",
        i.title +
          "\n" +
          new Date(i.submitted).toLocaleDateString() +
          " · " +
          ({
            requested: "Awaiting shop review",
            draft: "Quote in preparation",
            testing: "Fitting kit review",
            released: "Report available",
            closed: "Closed",
          }[i.stage] || i.stage),
      );
      if (i.order)
        add(
          box,
          "p",
          "Order #" +
            i.order +
            " · " +
            i.status +
            (i.status === "quoted"
              ? " · Open your private quote link to review."
              : ""),
        );
      if (i.notes) add(box, "p", i.notes);
      if (i.report) {
        add(box, "strong", "Workshop response");
        add(box, "p", i.report);
      }
      if (i.kit)
        add(
          box,
          "p",
          "Kit " +
            i.kit +
            " · Match the kit code before reporting. Use loose parts only. No drilling or trim removal.",
        );
      for (const c of i.checks || []) {
        const f = add(box, "form");
        add(f, "strong", c.title);
        add(f, "p", c.target + "\n" + c.instructions);
        if (c.review) add(f, "p", c.outcome + " · " + c.review);
        if (["accepted", "pending"].includes(c.review)) continue;
        const outcome = select(f, "Fit observation", {
          uncertain: "Unsure",
          fits: "Fits",
          tight: "Too tight",
          loose: "Too loose",
          interference: "Interference",
        });
        submit(f, "Submit observation", "observe", () => ({
          id: i.id,
          check: c.id,
          outcome: outcome.value,
        }));
      }
    }
    const f = add(root, "form");
    add(f, "h3", "New request");
    const service = select(f, "What would you like?", {
      review: "Engineering review and written advice",
      kit: "Engineering review + physical fitting kit",
      fabrication: "Fabricate one post mount after review",
    });
    const driver = select(f, "Wideband", {
      prv: "PRV 2MR50-NDY",
      morel: "Morel IP-VWB25.4",
    });
    const side = select(f, "Side, facing forward", {
      left: "Left pillar",
      right: "Right pillar",
    });
    add(
      f,
      "p",
      "Submit matching pillar photos below first if you have them. They stay private. The shop may need measurements or a test fit before fabrication.",
    );
    submit(f, "Request a quote", "request", () => ({
      service: service.value,
      driver: driver.value,
      side: side.value,
    }));
  }
  await draw();
}
