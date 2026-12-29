// app.js: connects the page to search.js
(() => {
  const PAGE = 20;                       // results shown at a time
  const $ = id => document.getElementById(id);
  const input = $("query"), state = $("state"), status = $("status");
  let search, results = [], shown = 0, typed = [], number = "";

  // create an element with safe text (never innerHTML, so typed code cannot run)
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  // wrap the matching words of a name in <mark>
  function highlight(node, text) {
    for (const part of text.split(/(\s+)/)) {
      const word = normalize(part);
      const hit = word && typed.some(t => matchWord(t, word));
      node.append(hit ? el("mark", "", part) : part);
    }
    return node;
  }

  function card({ company: c, label, matchedOn }) {
    const item = el("li");
    const top = el("div", "top");
    const title = el("h2");
    if (matchedOn.includes("name")) highlight(title, c.name); else title.textContent = c.name;
    top.append(title, el("span", "status " + c.status.toLowerCase().replace(/ /g, "-"), c.status));
    item.append(top);

    if (c.old_name) {
      const old = el("p", "old", "Previously ");
      const name = el("span");
      if (matchedOn.includes("old_name")) highlight(name, c.old_name); else name.textContent = c.old_name;
      old.append(name);
      item.append(old);
    }

    const facts = el("dl");
    const date = new Date(c.incorporated).toLocaleDateString("en-IN",
      { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
    const capital = "₹" + Number(c.paid_up_capital_inr).toLocaleString("en-IN");
    for (const [key, value] of [["Company number", c.company_number], ["State", c.state],
                                ["Incorporated", date], ["Paid-up capital", capital]]) {
      const box = el("div"), dd = el("dd", "", value);
      const at = key === "Company number" && matchedOn.includes("company_number")
        ? value.indexOf(number) : -1;
      if (at >= 0) {
        dd.textContent = value.slice(0, at);
        dd.append(el("mark", "", number), value.slice(at + number.length));
      }
      box.append(el("dt", "", key), dd);
      facts.append(box);
    }
    item.append(facts);
    if (label) item.append(el("p", "why", "Matched: " + label));
    return item;
  }

  function showMore() {
    $("results").append(...results.slice(shown, shown + PAGE).map(card));
    shown = Math.min(shown + PAGE, results.length);
    $("more").hidden = shown >= results.length;
  }

  function update() {
    if (!search) return;
    const text = input.value.trim().slice(0, MAX_LENGTH);
    typed = normalize(text).split(" ").filter(w => w && w !== "private" && w !== "limited");
    number = text.toUpperCase().replace(/[^A-Z0-9]/g, "");
    const filters = { state: state.value, status: status.value };
    const out = search(input.value, filters);
    results = out.results;
    shown = 0;
    $("results").replaceChildren();
    showMore();
    // the hint shows only when nothing is typed and no filter is chosen
    $("empty").hidden = Boolean(input.value || state.value || status.value);

    let message = results.length + (results.length === 1 ? " company" : " companies");
    if (out.kind === "vague") {
      message = "Add part of the company’s name. “Private Limited” is on too many companies.";
    } else if (out.kind === "none") {
      message = out.totalBeforeFilters
        ? `${out.totalBeforeFilters} matches are hidden by your filters. Clear a filter to see them.`
        : "No companies found. Try a shorter name, a different spelling or a company number.";
    }
    if (input.value.trim().length > MAX_LENGTH) {
      message += ` Only the first ${MAX_LENGTH} characters were searched.`;
    }
    $("summary").textContent = message;
  }

  let timer;
  input.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(update, 150); });
  state.addEventListener("change", update);
  status.addEventListener("change", update);
  $("more").addEventListener("click", showMore);
  $("clear").addEventListener("click", () => {
    input.value = state.value = status.value = "";
    update();
    input.focus();
  });

  const load = createLoader(async () => {
    const response = await fetch("companies.csv");
    if (!response.ok) throw new Error("HTTP " + response.status);
    return response.text();
  });

  load().then(companies => {
    $("loading").hidden = true;
    search = createSearch(companies);
    for (const [select, key] of [[state, "state"], [status, "status"]]) {
      const values = [...new Set(companies.map(c => c[key]))].sort();
      select.append(...values.map(v => new Option(v, v)));
    }
    update();
  }).catch(() => {
    $("loading").hidden = true;
    $("summary").textContent = "Company data could not be loaded. Check your connection and reload the page.";
  });
})();
