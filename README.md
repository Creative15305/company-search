# Company Search

## Project overview
A static web application for searching a dataset of 600 fictional companies, built as a take-home assignment for the FileSure AI Builder Intern role.

## Problem statement
People often do not know a company's exact registered name. They may misspell it, remember only part of it, use an old name, or confuse it with a similar company. This app helps them find the right record and tell similar ones apart.

## Features and functionality
- Search by current name, previous name or company number
- Fuzzy matching for spelling mistakes, plus partial and multi-word searches
- Ranked results
- State and status filters, usable with or without a search, plus "Clear all"
- Result cards showing name, previous name, status, company number, state, incorporation date and paid-up capital
- Highlighting of matching text and a "Matched:" label showing why a result appeared
- Results shown 20 at a time with "Show more"
- Messages for loading, load failure, no results, results hidden by filters, over-long input and searches containing only "Private Limited"
- Layout that adapts to narrow screens

## Search capabilities and fuzzy matching
The matching logic is custom JavaScript in `search.js`; no search library is used.

- Case, punctuation and extra spaces are ignored. `&` is read as "and", "Pvt" as "Private" and "Ltd" as "Limited".
- Words can be typed in any order, and partial words match from their start.
- Spelling mistakes are measured by edit distance, with a swapped pair of letters counted as one. Words of up to 3 letters must have no mistakes, 4 to 7 letters allow one, and longer words allow two.
- Split words can match joined ones ("blue peak" finds "Bluepeak").
- A half-typed "Private Limited" at the end is ignored.
- For queries of three or more words, one wrong word is tolerated when nothing matches every word.
- Company numbers match exactly, or partially from 4 characters including a digit. Number matching has no typo tolerance.
- Only the first 100 characters of a query are searched.

## Filters and ranking behaviour
Results are ranked in this order of match level:

1. Exact company number
2. Partial company number
3. Exact current name
4. Exact current name apart from "Private Limited" or filler words
5. Exact previous name
6. All words or word beginnings match
7. Joined words
8. All words match with spelling mistakes
9. All words but one match

Within a level, results are ordered by match closeness, matching legal suffix, current name before previous name, fewer extra words, Active status, name and company number. An empty search lists all companies with Active ones first.

Filters require an exact state or status and never change the ranking order.

## Tech stack
- HTML, CSS and JavaScript, with no framework, build step or backend
- Node.js built-in test runner (`node:test`)

## Project folder structure
```
company-search/
├── README.md
├── index.html       page structure
├── styles.css       design and responsive layout
├── app.js           connects the page to the search
├── search.js        CSV parsing, matching and ranking
├── tests.js         automated tests
├── companies.csv    dataset
└── ai-chats/
    ├── README.md
    ├── claude/      Claude conversation exports
    └── chatgpt/     ChatGPT conversation exports
```

## Dataset information
`companies.csv` has 600 rows with unique company numbers.

| Column | Meaning |
|---|---|
| `company_number` | Registration number |
| `name` | Current name |
| `old_name` | Previous name (filled in 90 rows) |
| `state` | One of 10 states |
| `incorporated` | Incorporation date |
| `status` | Active, Amalgamated, Strike Off or Under Liquidation |
| `paid_up_capital_inr` | Paid-up capital in rupees |

There are 424 distinct current names, so several companies share a name.

## How to run locally
From the project folder (Python is used only to serve the files):

```
python -m http.server 8000
```

Open http://localhost:8000. Opening `index.html` directly will not load the CSV.

## How to run tests
Requires Node.js 18 or later.

```
node --test tests.js
```

## Test results
18 tests, 18 passing. They cover the data, duplicate names, previous names, word order and partial words, spelling mistakes, company numbers, filters, ranking, empty, unusual and long input, and loading the CSV once.

These automated tests cover `search.js` only. Browser functionality was tested manually, not automatically.

## Limitations
- All searching happens in the browser, which suits this dataset size but not a very large one.
- The full CSV can be downloaded by anyone visiting the site.
- Words of up to 3 letters have no typo tolerance, and company numbers have none at all.

## Live demo
https://company-search-flame.vercel.app/?utm_source=chatgpt.com

## GitHub repository
https://github.com/Creative15305/company-search?utm_source=chatgpt.com

## AI tools and their role
Claude and ChatGPT were used during development. See [ai-chats/README.md](ai-chats/README.md) for what each contributed and what I did myself.
