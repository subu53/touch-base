# ADR 002: Bring your own LLM key, routed per task

Date: 2026-12-05. Status: accepted.

## Context
Paid tools in this space charge $19 to $199 a month, mostly for LLM calls. Free and cheap models now write decent short comments. Model prices and quality change monthly.

## Decision
Users paste their own keys. Two adapters cover the field: OpenAI-compatible (DeepSeek, Gemini, OpenRouter, OpenAI) and Anthropic. Each task has an ordered route. The router skips providers with no key and falls back on rate limits, outages and timeouts. Every call is logged with tokens, latency and cost.

Keys are encrypted at rest with AES-GCM 256 under a device key: a non-extractable WebCrypto key generated on first use and kept in IndexedDB. Exported backups never include keys or the device key.

Revised 2026-12-06: the first version asked for a passphrase. In real use the passphrase box was easy to miss and a failed save gave no feedback, so the key never stuck. Each provider now has its own Save and Test buttons, and Test makes one five-token call to prove the key works.

## Consequences
- Running cost is whatever the user's provider charges, often zero on free tiers.
- Some providers block direct browser calls (CORS). The extension avoids this through host permissions. The web app shows a clear error and points to the extension or a browser-friendly provider.
- A key in the browser is readable by any script running on the page, so the web build ships a strict CSP and loads no third-party code. A device key protects against copied disk files and backups, not against code running in the app itself.
- Next: Chrome built-in AI (Gemini Nano) as a free on-device tier where the hardware supports it.
