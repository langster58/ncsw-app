const input = document.querySelector("#catalogSearch");
const groups = [...document.querySelectorAll(".links")].map((list) => ({
  list,
  items: [...list.querySelectorAll("a")].map((a) => [
    a,
    a.textContent.toLowerCase(),
  ]),
}));
input.addEventListener("input", () => {
  const terms = input.value.toLowerCase().split(/\s+/);
  let count = 0;
  for (const { list, items } of groups) {
    let local = 0;
    for (const [a, text] of items) {
      a.hidden = !terms.every((t) => text.includes(t));
      if (!a.hidden) local++;
    }
    if (list.previousElementSibling?.tagName === "H2")
      list.previousElementSibling.hidden = !local;
    list.hidden = !local;
    count += local;
  }
  document.querySelector("#matchCount").textContent = count + " matches";
});
