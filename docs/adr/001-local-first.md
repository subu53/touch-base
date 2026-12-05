# ADR 001: Local-first, no backend

Date: 2026-12-05. Status: accepted.

## Context
One person runs this daily. A list of 2,000 people with their posts and touches fits in IndexedDB with room to spare. A backend adds hosting cost, an attack surface holding other people's profile data, and a login.

## Decision
All data lives in the browser (IndexedDB via Dexie). The web build is static files on GitHub Pages. Backups are JSON export and import.

## Consequences
- Hosting costs nothing. No server stores anyone's data.
- No sync between devices yet. Clearing browser data wipes the ledger, so the app tells you to export weekly.
- Revisit when teams or multi-device sync matter. Likely path: Cloudflare Workers + D1, or Supabase, with end-to-end encryption.
