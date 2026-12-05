# ADR 002: Bring your own LLM key, routed per task

Date: 2026-12-05. Status: accepted.

## Context
Paid tools in this space charge $19 to $199 a month, mostly for LLM calls. Free and cheap models now write decent short comments. Model prices and quality change monthly.

## Decision
Users paste their own keys. Two adapters cover the field: OpenAI-compatible (DeepSeek, Gemini, OpenRouter, OpenAI) and Anthropic. Each task has an ordered route. The router skips providers with no key and falls back on rate limits, outages and timeouts. Every call is logged with tokens, latency and cost.

Keys are encrypted at rest with PBKDF2 (310,000 iterations, SHA-256) and AES-GCM 256. Unlocked keys live in memory. In the extension they also sit in chrome.storage.session, which clears when Chrome closes.

## Consequences
- Running cost is whatever the user's provider charges, often zero on free tiers.
- Some providers block direct browser calls (CORS). The extension avoids this through host permissions. The web app shows a clear error and points to the extension or a browser-friendly provider.
- A browser key is exposed to any script running on the page, so the web build ships a strict CSP and loads no third-party code.
- Next: Chrome built-in AI (Gemini Nano) as a free on-device tier where the hardware supports it.
