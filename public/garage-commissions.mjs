export async function openCommission(root, car, request, links = {}) {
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
        ? idea
          ? "What would you like us to explore?"
          : "Anything we should know? (optional)"
        : "What did you notice? (optional)",
    );
    const notes = add(label, "textarea");
    if (task === "request") {
      notes.required = idea;
      notes.placeholder = idea
        ? "I’d like the speakers to blend in with the original trim…"
        : "I want a clear view through the windshield…";
    }
    const draftKey = task === "request" ? view : null;
    if (draftKey) {
      notes.value = drafts.get(draftKey) || "";
      notes.oninput = () => drafts.set(draftKey, notes.value);
    }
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
        if (draftKey) drafts.delete(draftKey);
        view = "history";
        await draw(
          task === "request"
            ? "Request received. Watch here for a reply. No purchase made."
            : "Fit observation submitted for review.",
        );
      } catch (e) {
        msg.textContent = e.message;
        button.disabled = false;
      }
    };
    return button;
  }
  const drafts = new Map();
  const css = new URL("./garage-commissions.css", import.meta.url).href;
  if (
    !Array.from(document.querySelectorAll("link")).some((s) => s.href === css)
  ) {
    const link = add(document.head, "link");
    link.rel = "stylesheet";
    link.href = css;
  }
  const models = [
    ["prv", "PRV", "2MR50-NDY", 74, 114.8, 66.5],
    ["morel", "Morel", "IP-VWB25.4", 83, 123.8, 67.5],
  ];
  let view = links.history ? "history" : "mount",
    choice = "",
    side = "left",
    service = "kit",
    idea = false,
    items = [],
    catalog;
  const pages = {
    mount: "Post mounts",
    custom: "Custom A-pillars",
    post: "Other speakers",
    other: "Ask for something else",
    history: "My requests",
  };
  const div = (p, c) => {
    const d = add(p, "div");
    d.className = c;
    return d;
  };
  function button(p, t, fn, c = "") {
    const b = add(p, "button", t);
    b.type = "button";
    b.className = c;
    b.onclick = fn;
    return b;
  }
  function go(page) {
    view = page;
    render();
    root.querySelector("h3").focus({ preventScroll: true });
    if (root.getBoundingClientRect().top < 0) root.scrollIntoView();
  }
  function render(message) {
    root.replaceChildren();
    root.className = "pillarWork e90";
    idea = ["custom", "other", "post"].includes(view);
    const bar = div(root, "trail");
    button(bar, "My BMW E90", () => go("car"));
    if (view !== "car") button(bar, "›   A-pillar", () => go("pillar"));
    if (pages[view]) add(bar, "span", "›   " + pages[view]);
    const split = div(root, "split"),
      tree = div(split, "tree"),
      body = div(split, "pane");
    const row = (page, title, c = "") => {
      const b = button(tree, title, () => go(page), c);
      if (view === page) b.setAttribute("aria-current", "page");
    };
    row("car", "BMW 328i  ·  E90", "vehicle");
    button(
      tree,
      (view === "car" ? "＋" : "−") + "   A-pillar",
      () => go(view === "car" ? "pillar" : "car"),
      "branch",
    );
    if (view !== "car")
      for (const k of ["mount", "custom", "post"]) row(k, pages[k], "leaf");
    if (links.photos) button(tree, "Pillar photos", links.photos);
    if (links.systems) button(tree, "Complete systems", links.systems);
    row("history", "My requests (" + items.length + ")");
    row("other", pages.other, "ask");
    const heading = add(
      body,
      "h3",
      pages[view] || (view === "car" ? "Explore your BMW" : "A-pillar"),
    );
    heading.tabIndex = -1;
    if (message) add(body, "p", message).role = "status";
    if (view === "car" || view === "pillar") {
      add(
        body,
        "p",
        "The A-pillars frame the windshield. Explore ways to bring the music up toward ear level.",
      );
      if (view === "car")
        button(body, "Explore the A-pillar →", () => go("pillar"), "primary");
      else {
        button(
          body,
          "Compare visible post mounts →",
          () => go("mount"),
          "primary",
        );
        button(body, "Blend speakers into the trim →", () => go("custom"));
      }
      return;
    }
    if (view === "history") {
      button(body, "Refresh requests", () =>
        draw().catch((e) => add(body, "p", e.message)),
      );
      if (!items.length)
        add(
          body,
          "p",
          "Your fitting kits and workshop replies will appear here.",
        );
      for (const i of items) {
        const box = add(body, "section");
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
      return;
    }
    if (view === "mount") {
      add(
        body,
        "p",
        "A small post holds the speakers in view beside the windshield. Both designs pair a wideband speaker with an Eminence SD28 tweeter.",
      );
      const cards = div(body, "cards");
      for (const [key, name, model, w, h, d] of models) {
        const box = div(cards, "mountCard");
        const art = div(box, "art");
        const r = w / 2,
          y = 134 - r,
          t = 134 - h + 18;
        art.innerHTML = `<svg viewBox="0 0 180 153" aria-hidden="true"><path d="M90 134v12h-13 26" stroke="#4c5a63" stroke-width="7"/><rect x="82" y="${t}" width="16" height="34" fill="#394954"/>
 ${[
   [y, r],
   [t, 18],
 ]
   .map(
     ([cy, radius]) =>
       `<g transform="translate(90 ${cy})"><circle r="${radius}" fill="#152331"/><circle r="${radius * 0.88}" fill="#435562" stroke="#99adb4"/><circle r="${radius * 0.74}" fill="#22313d" stroke="#081924" stroke-width="3"/><circle r="${radius * 0.42}" fill="#0e1d28" stroke="#536573"/><path d="M-5 -4q4 -5 10 -2" stroke="#7d919a" fill="none"/></g>`,
   )
   .join("")}
 <path d="M${90 - r} ${y}h-12m6 -4v8M${90 + r} ${y}h12m-6 -4v8" stroke="#61838e"/></svg>`;
        add(box, "h4", name);
        add(box, "small", model);
        add(box, "p", w + " mm wide\n" + h + " mm tall · " + d + " mm deep");
        const pick = button(
          box,
          choice === key ? "✓ " + name + " selected" : "Choose " + name,
          () => {
            choice = key;
            render();
            root
              .querySelector(".selection")
              .scrollIntoView({ block: "nearest" });
            root
              .querySelector(".selection select")
              .focus({ preventScroll: true });
          },
          "pick",
        );
        pick.setAttribute("aria-pressed", String(choice === key));
      }
      add(
        body,
        "p",
        "Shown at the same scale. PRV is 9 mm narrower and shorter. Dimensions are design estimates. Fit in your BMW still needs checking.",
      );
      if (!choice) {
        button(body, "Have different speakers in mind? →", () => go("post"));
        return;
      }
    } else {
      add(
        body,
        "p",
        {
          custom:
            "Prefer a built-in look? Tell us how you want the pillars to look and how much original trim you want to keep.",
          post: "Already own speakers? We can check whether a post mount could work with them.",
          other:
            "Tell us what you’d like to change about listening in your BMW. You can include speakers or ideas you haven’t seen here.",
        }[view],
      );
      add(
        body,
        "p",
        "The workshop will review your idea and reply here. No fit or availability is assumed.",
      );
    }
    const f = add(body, "form");
    f.className = "selection";
    add(
      f,
      "h4",
      idea
        ? "Ask the workshop"
        : models.find((m) => m[0] === choice)[1] + " post mount",
    );
    let driver;
    if (idea) {
      driver = select(f, "Speaker preference (optional)", {
        advise: "Help me choose",
      });
      (catalog ? Promise.resolve(catalog) : call("options"))
        .then((data) => {
          catalog = data;
          for (const o of data.options)
            if (view !== "post" || o.post)
              driver.add(new Option(o.name, o.slug));
        })
        .catch(() => add(f, "p", "You can include a model in your message."));
    } else {
      const what = select(f, "What would you like?", {
        kit: "Try a fitting kit",
        review: "Get written advice",
        fabrication: "Have a mount made",
      });
      what.value = service;
      const info = add(f, "p");
      what.onchange = () => {
        service = what.value;
        info.textContent =
          service === "kit"
            ? "Test the size and position on one side before deciding. The kit includes sample parts only."
            : "We’ll review one side and confirm the scope with you.";
      };
      what.onchange();
    }
    const which = select(f, "Which side, facing forward?", {
      left: "Left A-pillar",
      right: "Right A-pillar",
    });
    which.value = side;
    which.onchange = () => (side = which.value);
    if (!idea)
      add(
        f,
        "p",
        "We’ll send a separate quote for approval. No payment today. Speakers and installation are separate.",
      );
    if (links.photos)
      button(f, "Add private photos first (optional)", links.photos);
    const send = submit(
      f,
      idea ? "Send my idea" : "Request fitting kit",
      "request",
      () => ({
        side,
        service: idea ? view : service,
        driver: idea ? driver.value : choice,
      }),
    );
    if (!idea)
      f.querySelector("select").addEventListener("change", () => {
        send.textContent =
          service === "kit" ? "Request fitting kit" : "Request a quote";
      });
    if (!idea && service !== "kit") send.textContent = "Request a quote";
  }
  async function draw(message) {
    items = (await call("list")).items;
    render(message);
  }
  await draw();
}
