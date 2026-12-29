// search.js: all search logic. Works in the browser and in Node.

const MAX_LENGTH = 100;
const LEGAL_WORDS = ["private", "limited"];       // on almost every company
const FILLER_WORDS = ["the", "company", "co"];

// Match levels: a smaller number means a more relevant result
const TIER = {
  NUMBER_EXACT: 1, NUMBER_PART: 2, NAME_EXACT: 3, NAME_NO_SUFFIX: 4,
  OLD_EXACT: 5, WORDS: 6, JOINED: 7, TYPO: 8, SOME_WORDS: 9
};

// 1. Clean text, so "Pvt. LTD " and "private limited" look the same
function normalize(text) {
  return String(text).toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\bpvt\b/g, "private")
    .replace(/\bltd\b/g, "limited")
    .trim();
}

const split = text => text.split(" ").filter(Boolean);
const meaningful = words =>
  words.filter(w => !LEGAL_WORDS.includes(w) && !FILLER_WORDS.includes(w));
const legal = words => words.filter(w => LEGAL_WORDS.includes(w)).join(" ");

// 2. Count typing mistakes between two words (a swapped pair counts as one)
function distance(a, b) {
  const d = [];
  for (let i = 0; i <= a.length; i++) {
    d[i] = [i];
    for (let j = 1; j <= b.length; j++) {
      if (i === 0) { d[i][j] = j; continue; }
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[a.length][b.length];
}

// 3. How well does one typed word match one name word? null = no match
function matchWord(typed, word) {
  if (typed === word) return { cost: 0, typo: false };
  if (word.startsWith(typed)) return { cost: 1, typo: false };
  const allowed = typed.length <= 3 ? 0 : typed.length <= 7 ? 1 : 2;
  if (allowed > 0) {
    const d = distance(typed, word);
    if (d <= allowed) return { cost: 1 + d, typo: true };
  }
  // a longer half-typed word with one mistake, e.g. "helthc" for "healthcare"
  if (typed.length >= 6 && distance(typed, word.slice(0, typed.length)) === 1) {
    return { cost: 3, typo: true };
  }
  return null;
}

// 4. Match every typed word to a different name word, in any order
function matchWords(typedWords, nameWords) {
  const free = [...nameWords];
  let matched = 0, cost = 0, typo = false;
  for (const typed of typedWords) {
    let best = null;
    free.forEach((word, i) => {
      const m = matchWord(typed, word);
      if (m && (!best || m.cost < best.cost)) best = { ...m, i };
    });
    if (best) {
      free.splice(best.i, 1);
      matched++;
      cost += best.cost;
      typo = typo || best.typo;
    }
  }
  return { matched, cost, typo, extra: meaningful(free).length };
}

// "priv", "lim", "lt": the user is still typing Private Limited
const isHalfSuffix = word =>
  ["private", "limited", "pvt", "ltd"].some(w => w.startsWith(word));

// 5. Score one name (current or old) against the query
function scoreName(query, name, isOld) {
  if (!name.text) return null;               // blank old_name
  const result = tier => ({
    tier, cost: 0, extra: 0, field: isOld ? 1 : 0,
    suffix: query.legal && query.legal !== name.legal ? 1 : 0
  });
  if (name.text === query.text) {
    return result(isOld ? TIER.OLD_EXACT : TIER.NAME_EXACT);
  }
  if (name.core === query.core) {
    return result(isOld ? TIER.OLD_EXACT : TIER.NAME_NO_SUFFIX);
  }
  let words = query.words;
  let m = matchWords(words, name.words);
  if (m.matched < words.length && words.length > 1 && name.legal &&
      isHalfSuffix(words[words.length - 1])) {
    words = words.slice(0, -1);
    m = matchWords(words, name.words);
  }
  const all = m.matched === words.length;
  const details = { cost: m.cost, extra: m.extra };
  if (all && !m.typo) return { ...result(TIER.WORDS), ...details };
  // "blue peak" should find "Bluepeak"
  const joined = words.join("");
  if (joined.length >= 5 && name.words.join("").includes(joined)) {
    return result(TIER.JOINED);
  }
  if (all) return { ...result(TIER.TYPO), ...details };
  // long queries may have ONE wrong or additional word
  if (words.length >= 3 && m.matched === words.length - 1) {
    return { ...result(TIER.SOME_WORDS), ...details };
  }
  return null;
}

function scoreNumber(query, number) {
  if (query.number === number) return TIER.NUMBER_EXACT;
  // partial: at least 4 characters including a digit
  if (query.number.length >= 4 && /\d/.test(query.number) && number.includes(query.number)) {
    return TIER.NUMBER_PART;
  }
  return null;
}

const compare = (a, b) =>
  a.tier - b.tier || a.cost - b.cost || a.suffix - b.suffix ||
  a.field - b.field || a.extra - b.extra ||          // current before old
  activeFirst(a, b);                                 // then tie-breakers

const activeFirst = (a, b) =>
  (b.company.status === "Active") - (a.company.status === "Active") ||
  a.company.name.localeCompare(b.company.name) ||
  a.company.company_number.localeCompare(b.company.company_number);

// 6. Prepare the data ONCE, then return a search function
function createSearch(companies) {
  const prepare = raw => {
    const text = normalize(raw), words = split(text);
    return { text, words: meaningful(words), core: meaningful(words).join(" "), legal: legal(words) };
  };
  const rows = companies.map(company => ({
    company, name: prepare(company.name), old: prepare(company.old_name || "")
  }));

  return function search(input = "", { state = "", status = "" } = {}) {
    const typed = String(input).trim().slice(0, MAX_LENGTH);
    const query = { ...prepare(typed), number: typed.toUpperCase().replace(/[^A-Z0-9]/g, "") };
    let kind = "ok", found = [];

    if (!typed) {
      kind = "empty";
      found = rows.map(r => ({ company: r.company, label: "", matchedOn: [] })).sort(activeFirst);
    } else if (!query.words.length && query.legal) {
      kind = "vague";                        // only "private limited"
    } else {
      for (const row of rows) {
        const numberTier = scoreNumber(query, row.company.company_number);
        if (numberTier) {
          found.push({ company: row.company, tier: numberTier, cost: 0, suffix: 0, extra: 0, field: 0,
            label: "Company number", matchedOn: ["company_number"] });
          continue;
        }
        if (!query.words.length) continue;
        const current = scoreName(query, row.name, false);
        const old = scoreName(query, row.old, true);
        const scores = [current, old].filter(Boolean)
          .sort((a, b) => a.tier - b.tier || a.cost - b.cost);
        if (!scores.length) continue;
        const best = scores[0];
        const source = best.field ? "Previous name" : "Current name";
        const note = best.tier === TIER.TYPO ? " (close spelling)"
          : best.tier === TIER.SOME_WORDS ? " (some words)" : "";
        found.push({ company: row.company, ...best, label: source + note,
          matchedOn: [current && "name", old && "old_name"].filter(Boolean) });
      }
      // "some words" results only appear when nothing matches every word
      if (found.some(r => r.tier < TIER.SOME_WORDS)) {
        found = found.filter(r => r.tier < TIER.SOME_WORDS);
      }
      found.sort(compare);
    }

    // 7. Filters only remove rows, so the ranking order is kept
    const results = found.filter(({ company }) =>
      (!state || company.state === state) && (!status || company.status === status));
    if (kind === "ok" && !results.length) kind = "none";
    return { kind, results, totalBeforeFilters: found.length };
  };
}

// 8. Read CSV text (handles quoted values)
function parseCSV(text) {
  const table = [[""]];
  let quoted = false;
  text = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").trim();
  for (let i = 0; i < text.length; i++) {
    const c = text[i], row = table[table.length - 1];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') { row[row.length - 1] += '"'; i++; }
      else quoted = !quoted;
    } else if (c === "," && !quoted) row.push("");
    else if (c === "\n" && !quoted) table.push([""]);
    else row[row.length - 1] += c;
  }
  const [headers, ...rows] = table;
  return rows.map(r => Object.fromEntries(headers.map((h, i) => [h, r[i] || ""])));
}

// 9. Load the CSV only once; later calls reuse the same result
function createLoader(readText) {
  let cache = null;
  return () => {
    if (!cache) {
      cache = readText().then(parseCSV).catch(error => { cache = null; throw error; });
    }
    return cache;
  };
}

if (typeof module !== "undefined") {
  module.exports = { normalize, createSearch, parseCSV, createLoader, MAX_LENGTH };
}
