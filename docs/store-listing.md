# Chrome Web Store listing (v0.2.0)

## Store listing tab

Name (from manifest): touch-base: Comment Drafter & Touch Tracker for LinkedIn

Summary (132 characters max, from manifest):
Draft LinkedIn comments in your voice and track every touch. Your keys, your data, your hands on the post button.

Category: Productivity (Workflow & Planning)

Language: English

Description:
touch-base helps you warm up the people you want to work with on LinkedIn, one real comment at a time.

Highlight a post, right-click, and pick "Draft a comment with touch-base". The side panel gives you three drafts, each a different move: extend their point with your experience, ask a question they will enjoy answering, or offer a respectful counterpoint. Type your own rough take first and touch-base polishes your idea instead of inventing one.

It learns your voice from your own writing:
- A 90-second setup: paste three comments you wrote, or pick from A/B/C examples
- A voice card of your real habits: length, sentence rhythm, openings, questions
- A comment bank of your own comments. Each draft gets the three closest as examples
- When you rewrite a draft before posting, your version joins the bank. Untouched AI drafts never do
- Every 10 edits, a one-click review suggests new habits for your voice card

A built-in style checker flags praise openers, long dashes, hashtags, groups of three, drafts longer than you normally write, and any word you ban.

You post on LinkedIn yourself. touch-base never reads, clicks or posts on any website for you.

What it tracks for you:
- Conversations started: threads where the author answered you
- One comment per thread, then up to two replies, each only after the author answers
- A connection request reminder as soon as someone replies to you
- A cap on touches per person each month, only on their latest post
- A "Due today" list with what each person is focused on
- Cost per draft

Try it with no key: click "Try a sample". Then bring your own AI key: DeepSeek, Google Gemini, OpenRouter, OpenAI or Anthropic. Keys are encrypted on your device. Your people, posts and notes stay in your browser. No account, no server, no tracking.

Open source under Apache-2.0: https://github.com/subu53/touch-base

## Graphic assets

- Store icon: public-ext/icon-128.png
- Screenshot 1 (1280x800): the side panel next to a LinkedIn post, headline "Three moves, your voice". Blur every real name and face. No LinkedIn logo.
- Screenshot 2 (1280x800): voice card and comment bank, headline "Learns from your edits".
- Screenshot 3 (1280x800): Ledger with Conversations started and Due today.
- Small promo tile (440x280): pine #1E7A4F with bone #F2E7CF text.

## Privacy practices tab

Single purpose:
Draft LinkedIn comments and replies in the user's own voice from text the user highlights, and keep a private log of the user's engagement with each person.

Permission justifications:
- sidePanel: The whole interface runs in Chrome's side panel so the user drafts next to the post they are reading.
- contextMenus: Adds one right-click item, "Draft a comment with touch-base", which passes the text the user highlighted to the side panel.
- storage: Uses chrome.storage.session to hand the highlighted text from the right-click menu to the side panel. Session storage clears when Chrome closes. The user's people, touches, voice settings and encrypted API keys live in the extension's own IndexedDB on the device, which needs no permission.
- Host permissions (optional, requested at runtime): api.deepseek.com, generativelanguage.googleapis.com, openrouter.ai, api.openai.com, api.anthropic.com. Nothing is granted at install. When the user saves an API key for a provider, Chrome asks for access to that one provider's API host. The extension sends drafting requests there with the user's own key. It has no access to any other site.

Remote code: No, I am not using remote code.

Data usage, tick:
- Personally identifiable information (the author's name and the user's own notes about that person go to the AI provider the user chose, to write the draft)
- Authentication information (the user's API key goes to its own provider as the login for each request)
- Website content (the post text the user highlights goes to the AI provider the user chose)

Leave every other data type unticked.

Certify all three statements.

Privacy policy URL: https://subu53.github.io/touch-base/privacy.html

## Test instructions (at submit)

No login needed. Open the side panel from the toolbar icon. Click "Try a sample, no key needed" to see three drafts and the style checker with no API key. For live drafts, open Settings, paste the test key below under DeepSeek, click Save and choose Allow, then highlight text on any page, right-click and pick "Draft a comment with touch-base".

## Distribution tab

Visibility: Public. Regions: All regions. Pricing: Free.
