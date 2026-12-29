// tests.js: run with   node --test tests.js
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const { createSearch, parseCSV, createLoader } = require("./search.js");

const companies = parseCSV(fs.readFileSync(path.join(__dirname, "companies.csv"), "utf8"));
const search = createSearch(companies);
const names = out => out.results.map(r => r.company.name);
const numbers = out => out.results.map(r => r.company.company_number);
const QUILLON = "U91543WB1991PTC100411";

test("CSV has 600 rows with unique numbers", () => {
  assert.equal(companies.length, 600);
  assert.equal(new Set(companies.map(c => c.company_number)).size, 600);
});

test("duplicate current names stay separate", () => {
  const out = search("Aarohan Agro");
  assert.equal(out.results.length, 3);
  assert.equal(new Set(numbers(out)).size, 3);
  assert.equal(out.results[0].company.status, "Active");
});

test("relevance beats Active status", () => {
  const first = search("Aarohan Agro Limited").results[0].company;
  assert.equal(first.name, "Aarohan Agro Limited");
  assert.equal(first.status, "Strike Off");
});

test("old name is found and labelled", () => {
  const first = search("Everline Foods").results[0];
  assert.equal(first.company.company_number, QUILLON);
  assert.equal(first.label, "Previous name");
});

test("current and old-name matches both appear, current first", () => {
  const current = new Set(companies.map(c => c.name));
  const pair = companies.find(c => current.has(c.old_name));
  assert.ok(pair, "the data has such a case");
  const out = search(pair.old_name);
  assert.ok(numbers(out).includes(pair.company_number));
  assert.equal(out.results[0].label, "Current name");
  assert.ok(out.results.some(r => r.label === "Previous name"));
});

test("multi-word, any order, partial words", () => {
  for (const q of ["quillon agro india", "india agro quillon", "quil agr", "  QUILLON   agro "]) {
    assert.ok(numbers(search(q)).includes(QUILLON), q);
  }
});

test("spelling mistakes", () => {
  for (const q of ["Quilon Agro", "Qiullon Agro", "Quillon Agor", "agro quillom"]) {
    assert.ok(numbers(search(q)).includes(QUILLON), q);
  }
});

test("split words and one wrong word", () => {
  assert.ok(names(search("blue peak foods")).some(n => n.startsWith("Bluepeak Foods")));
  assert.equal(search("Quillon Agro Chennai").results[0].label, "Current name (some words)");
});

test("Infra is not India", () => {
  assert.ok(names(search("Aarohan Infra")).every(n => n.includes("Infra")));
});

test("company number: exact, partial, lowercase, spaces", () => {
  assert.equal(search(QUILLON).results[0].company.company_number, QUILLON);
  assert.equal(search("u91543wb 1991ptc100411").results[0].company.company_number, QUILLON);
  assert.ok(numbers(search("100411")).includes(QUILLON));
  assert.ok(numbers(search("U91543WB")).includes(QUILLON));
  assert.equal(search("U91543WB1991PTC999999").kind, "none");
});

test("filters keep the ranking order", () => {
  const all = numbers(search("Aarohan"));
  const some = search("Aarohan", { status: "Active" });
  assert.deepEqual(numbers(some), all.filter(n => numbers(some).includes(n)));
  const one = search("Aarohan Agro", { state: "Maharashtra", status: "Active" });
  assert.equal(one.results.length, 1);
});

test("filters can hide every match", () => {
  const out = search("Everline Foods", { state: "Kerala" });
  assert.equal(out.kind, "none");
  assert.ok(out.totalBeforeFilters > 0);
});

test("empty input", () => {
  assert.equal(search("").results.length, 600);
  assert.equal(search("    ").kind, "empty");
  assert.ok(search("", { state: "Delhi" }).results.every(r => r.company.state === "Delhi"));
});

test("no results, odd and long input", () => {
  for (const q of ["zzzz", "@#$%", "🙂", "<script>alert(1)</script>", "x".repeat(1000)]) {
    assert.equal(search(q).kind, "none", q.slice(0, 20));
  }
  assert.equal(search("private limited").kind, "vague");
});

test("CSV is loaded only once", async () => {
  let reads = 0;
  const load = createLoader(async () => { reads++; return "name\nA"; });
  await Promise.all([load(), load()]);
  await load();
  assert.equal(reads, 1);
});

test("half-typed last word still matches", () => {
  assert.ok(numbers(search("Quillon A")).includes(QUILLON));
});

test("at the same match level, current names come before old names", () => {
  const results = search("quilon agr").results;
  const firstOld = results.findIndex(r => r.field === 1);
  const lastCurrent = results.map(r => r.field).lastIndexOf(0);
  assert.ok(firstOld > lastCurrent);
});

test("half-typed Private Limited is ignored", () => {
  for (const q of ["Quillon Priv", "Quillon Agro India Private Lim", "Quillon Agro India Pvt Lt"]) {
    const first = search(q).results[0];
    assert.ok(first, q);
    assert.equal(first.label, "Current name", q);
  }
});
