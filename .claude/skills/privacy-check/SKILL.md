---
name: privacy-check
description: Check a Pica change for privacy impact. Use when a change collects, stores, logs, or sends data to a third party (new database tables, logging request data, a new external service, rate limiting, cookies or browser storage), when it changes who can see what, when committing test documents, or when asked about privacy or data protection.
---

# Privacy check

Pica is a public repo for private installations that hold a family's finances. The repo contains no personal data, and an installation shows nothing to who isn't signed in.

## 1. What does the change handle?

- **Collected:** does it read anything about a person or a document?
- **Stored:** does anything new go into the database, cookies or `localStorage`? For how long?
- **Logged:** no names, amounts, account numbers, file names or document text in logs or error messages.
- **Sent:** does it call a new external service? What does the request contain?
- **Shown:** can someone see more than before? Everyone who signs in sees all accounts, nobody else sees anything.
- **Published:** does it commit a document, a fixture or a screenshot? Only made-up ones.

If every answer is "no", say so and stop.

## 2. Keep it minimal

- Never store raw IPs. Give stored data the shortest lifetime that works.
- An answer without a signed-in user says nothing about the data.
- Read the whole diff before committing: `npm run lint:private` finds account numbers, not names or amounts.

## 3. Update the privacy page

The privacy page is in `src/app/[lang]/privacy/`, one file per language. Update all of them in the same PR when data flows change: what is stored, for how long, and which services receive which data. Update the date in `page.tsx`. Check claims against the code.

## 4. Report

State what data the change handles, what was minimized, and what was updated on the privacy page (or why nothing needed to be).
