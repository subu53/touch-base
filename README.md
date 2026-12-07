# touch-base

A local-first LinkedIn assistant for warm outreach. It drafts comments and replies in your voice, checks every draft against your own style rules, and keeps a ledger of every touch with every person. You post on LinkedIn yourself. touch-base never reads, clicks or posts on LinkedIn for you.

Runs in two shells from one codebase:

- Web app (installable PWA): https://subu53.github.io/touch-base/
- Chrome extension: a side panel next to LinkedIn, plus a right-click "Draft a comment" on any text you highlight.

Bring your own LLM key. DeepSeek, Gemini, OpenRouter, OpenAI and Anthropic work out of the box. Paste a key in Settings, click Save, then Test. No server, no account, no tracking.

## How a day runs

1. Open Ledger. "Due today" lists who replied to you (send the connection request) and who is ready for their next touch.
2. Open a person's latest post on LinkedIn. Highlight the text, right-click, pick "Draft a comment with touch-base".
3. Pick one of three drafts. Drafts breaking your rules show in red with the reason. Edit, copy, post it on LinkedIn by hand.
4. Click "I posted this". The ledger records the touch.
5. When the author replies, switch to "Reply to author", paste their reply, and draft. The app stops you at two replies per thread and queues a connection request.

## Your voice, measured

- **Voice card.** Measured habits from your own writing: typical length, sentence rhythm, openings, contractions, questions, plus habits you add. About 100 tokens per draft.
- **Comment bank.** Your real comments, tagged by move. Each draft gets the three closest by keyword overlap, picked in the browser with no extra call.
- **Learning from edits.** Rewrite a draft by 25% or more before posting and your version joins the bank. Untouched AI drafts never do, so the bank never fills with model text.
- **Voice review.** Every 10 edits, one call reads your changes and proposes two or three habits. You accept or dismiss each one.
- **Three moves.** Every comment comes as experience, question and respectful tension. A "your take" box turns touch-base into an editor of your idea.
- **Warmth.** Drafts know where the relationship stands (first contact, seen, replied, connected) and what you noted about the person.
- **Sample mode.** "Try a sample" shows the whole flow with no API key.

## The rules it enforces

| Rule | Default | Where |
| --- | --- | --- |
| Comments per thread | 1 | Settings, Engagement rules |
| Replies per thread, each after an author reply | 2 | Settings, Engagement rules |
| Touches per person in 30 days (a thread counts once) | 3 | Settings, Engagement rules |
| Only touch a post newer than the last one you touched | on | built in |
| Author replied and you are not connected: request goes in the queue | on | built in |
| A piece of your work ("receipt") in one comment out of N, least recently used first | 1 in 4 | Settings, Your voice |
| No long dashes, semicolons, hashtags, praise openers or banned words | your list | Settings, Your voice |

The rules live in `src/core/rules.ts` and `src/core/lint.ts` as pure functions with unit tests. No model decides whether you broke a rule.

## Architecture

```
 Browser (PWA or Chrome side panel)
 ├─ UI: Draft | Ledger | Usage | Settings          src/ui
 ├─ Rules engine + style linter (pure TypeScript)  src/core/rules.ts, lint.ts
 ├─ Prompt library (markdown)                       prompts/
 ├─ LLM router: route per task, fallback on error   src/core/llm
 │    adapters: OpenAI-compatible, Anthropic
 ├─ Storage: IndexedDB via Dexie                    src/core/db.ts
 └─ Key vault: PBKDF2 + AES-GCM (WebCrypto)         src/core/vault.ts
          │
          └── HTTPS straight to the LLM provider. Nothing else.
```

Design decisions are written up in `docs/adr/`.

## Install the extension (developer mode)

1. Download `touch-base-extension.zip` from the latest GitHub Actions run (or run `npm run build:ext`).
2. Unzip it.
3. Go to `chrome://extensions`, switch on Developer mode, click "Load unpacked", pick the unzipped folder.
4. Pin touch-base and click the icon to open the side panel.

## Run it yourself

```
npm ci
npm run dev        # web app on localhost
npm test           # rules, linter, vault, router
npm run build      # dist/ (web) and dist-ext/ (extension)
```

## Privacy and security

- All data stays in your browser's IndexedDB. Export a backup from Settings.
- API keys are encrypted at rest (AES-GCM) under a non-extractable device key, and backups never include them.
- The web build ships a strict Content Security Policy: scripts from its own origin only, network calls to the five LLM providers only.
- The extension asks for no access to linkedin.com and injects nothing into any page. It receives only the text you highlight, when you pick the menu item.
- Pasted post text is rendered as text, never as HTML.

## Privacy

Privacy policy: https://subu53.github.io/touch-base/privacy.html

## Licence

Apache-2.0.

## Built by

<img src="https://esubutech.online/sammy-subu.jpg" alt="Sammy Mutuku, founder of Esubu Tech" width="140" align="left" style="margin-right:16px" />

**Sammy Mutuku**, founder of [Esubu Tech](https://esubutech.online/ai/), Nairobi.

Sammy holds a BSc in Data Science from KCA University and is doing an MSc in Artificial Intelligence at the Open University of Kenya, with a focus on responsible and explainable AI. He trained in applied data science at WorldQuant University, interned as a research consultant at WorldQuant BRAIN, and serves as an AMLD Africa brand ambassador. Before data science he co-founded Soko Huru, a marketplace for over 2,500 Kenyan businesses.

[LinkedIn](https://www.linkedin.com/in/samsubu) · [Esubu Tech AI](https://esubutech.online/ai/) · [GitHub](https://github.com/subu53)

<br clear="left" />
