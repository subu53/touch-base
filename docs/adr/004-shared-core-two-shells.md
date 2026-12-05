# ADR 004: One core, two shells

Date: 2026-12-05. Status: accepted.

## Context
A web app is easy to share and install anywhere. A Chrome side panel sits next to LinkedIn, removes tab switching, and avoids CORS limits on LLM calls.

## Decision
`src/core` holds rules, linter, prompts, router, storage and vault, with no UI or browser-shell code. The same React UI builds twice: `vite build --mode web` to `dist/` for GitHub Pages, and `vite build --mode extension` to `dist-ext/` as a Manifest V3 extension.

## Consequences
- One test suite covers the logic for both shells.
- Each shell keeps its own IndexedDB, so data does not move between them without export and import.
