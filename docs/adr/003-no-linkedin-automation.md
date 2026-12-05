# ADR 003: touch-base never automates LinkedIn

Date: 2026-12-05. Status: accepted.

## Context
LinkedIn's User Agreement bans software and browser extensions which scrape, automate activity on, or change the appearance of its site. Accounts using them get restricted or closed. The user's LinkedIn account is the asset this tool exists to grow.

## Decision
- No content scripts. No host permission for linkedin.com. Nothing injected into any page.
- No web-accessible resources, so a page has no file to probe for.
- Post text arrives only by paste, or through Chrome's context menu, which hands the extension the text the user highlighted at the moment they choose the menu item.
- Every like, comment, reply and request on LinkedIn is done by the user's own hands. The app drafts, checks rules, and records.

## Consequences
- More clicks than a bot, by design.
- No automatic feed of buyers' posts. A future opt-in feed through a third-party data API (for example Apify) would move collection off the user's account, stay off by default, and carry a clear warning.
