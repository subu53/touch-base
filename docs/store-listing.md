# Chrome Web Store listing

## Store listing tab

Name: touch-base

Summary (132 characters max):
Draft LinkedIn comments in your voice, track every touch, and keep your own rules. Your keys, your data, you press post.

Category: Productivity (Workflow & Planning)

Language: English

Description:
touch-base helps you warm up the people you want to work with on LinkedIn, one real comment at a time.

Highlight a post, right-click, and pick "Draft a comment with touch-base". The side panel gives you three drafts in your voice. A built-in style checker flags praise openers, long dashes, hashtags and any word you ban, before you post.

You post on LinkedIn yourself. touch-base never reads, clicks or posts on any website for you.

What it tracks for you:
- One comment per thread, then up to two replies, each only after the author answers you
- A connection request reminder as soon as someone replies to you
- A cap on touches per person each month, only on their latest post
- A "Due today" list of who to touch next
- Usage and cost per draft

Bring your own AI key: DeepSeek, Google Gemini, OpenRouter, OpenAI or Anthropic. Keys are encrypted on your device with your passphrase. Your people, posts and notes stay in your browser. No account, no server, no tracking.

Open source under Apache-2.0: https://github.com/subu53/touch-base

## Graphic assets

- Store icon: public-ext/icon-128.png (in the extension zip)
- Screenshots (1280x800): store-1.png, store-2.png
- Small promo tile (440x280): promo-440x280.png

## Privacy practices tab

Single purpose:
Draft LinkedIn comments and replies in the user's own voice from text the user highlights, and keep a private log of the user's engagement with each person.

Permission justifications:
- sidePanel: The whole interface runs in Chrome's side panel so the user drafts next to the post they are reading.
- contextMenus: Adds one right-click item, "Draft a comment with touch-base", which passes the text the user highlighted to the side panel.
- storage: Holds the text passed from the right-click menu and the unlocked API keys in session storage, which clears when Chrome closes.
- Host permissions (api.deepseek.com, generativelanguage.googleapis.com, openrouter.ai, api.openai.com, api.anthropic.com): The extension sends drafting requests to the AI provider the user chose, using the user's own API key. It has no access to any other site.

Remote code: No, I am not using remote code.

Data usage, tick:
- Website content (the text the user highlights is sent to the AI provider the user configured, to produce drafts)

Leave every other data type unticked.

Certify all three statements:
- I do not sell or transfer user data to third parties, outside of the approved use cases
- I do not use or transfer user data for purposes unrelated to my item's single purpose
- I do not use or transfer user data to determine creditworthiness or for lending purposes

Privacy policy URL: https://subu53.github.io/touch-base/privacy.html

## Distribution tab

Visibility: Public (or Unlisted for a quiet first week)
Regions: All regions
Pricing: Free
