# Substation Sales Desk

A no-cost, static web app for the current D1–D5 sales workflow. It uses the repository’s `leads.csv` and `outreach.md` as its starting data and has no paid APIs, subscriptions, database, analytics, or third-party JavaScript.

## Run locally

From the repository root:

```sh
python3 -m http.server 8000
```

Open `http://localhost:8000` in a browser. No npm install or account is required. Stop the server with `Ctrl+C`.

## What it does

- Browse and filter the 49 public organization leads and their source links.
- Review and copy the nine Armenian message drafts.
- Log a message only **after a person sends it manually**; the site never sends email, DMs, or calls.
- Record human replies and run a one-variable A/B test. A provisional comparison requires at least 10 sends per group; the confirmation threshold requires 20 per group.
- Record projects and actual received payments. A sale counts only after written agreement and receipt of at least 50% of the agreed price.
- Calculate project margin and payment allocations of 50% / 20% / 15% / 15%, keeping the allocation labels neutral because their purposes were not provided.
- Export test results as TSV, leads as CSV, and all locally stored entries as a JSON backup.

## Data and privacy

Operational entries are stored in the browser’s `localStorage` for this site origin. They are not synced to a server or another device. Clearing browser storage or changing the site origin can remove or separate that data, so download the JSON backup regularly. The 49 seeded leads are public organization contacts; verify older or secondary-source details before outreach. Never enter passwords, payment-card data, or other secrets.

The dashboard starts with no sends, replies, sales, or revenue. Only enter figures that actually occurred; the app does not fill missing historical performance.

## Tests

Run the dependency-free checks with:

```sh
node --test tests/sales-desk.test.cjs
```
