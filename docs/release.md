# Release checklist

One listing, one item ID: dllbggopefeeoipkkkodkalabkigfmco. Never publish a second listing for testing.

## 1. Build and check

    npm ci
    npm run typecheck && npm test
    npm run build && npm run zip:ext

## 2. Test the exact zip

1. Make a fresh Chrome profile (profile menu, Add, Continue without an account).
2. Unzip touch-base-extension.zip to a new folder.
3. chrome://extensions, turn on Developer mode, Load unpacked, pick the folder.
4. Check: toolbar icon opens the side panel, "Try a sample" works with no key.
5. Save a DeepSeek key. Chrome must ask for api.deepseek.com only. Click Allow, then Test.
6. Highlight text on any page, right-click, "Draft a comment with touch-base". The panel opens and the text lands.
7. Right-click a second highlight while the panel is open. The text updates.
8. Draft, edit one draft by more than a quarter, click "I posted this". Settings, Comment bank now shows it as "your edit".
9. Export a backup, remove the extension, load it again, import the backup. People and bank come back, keys do not.

## 3. Upload

1. Developer Dashboard, touch-base, Package, Upload new package.
2. Store listing and Privacy tabs: paste from docs/store-listing.md if anything changed.
3. Submit with "Defer publishing" ticked, so the approved version waits for you.
4. Once approved, publish with a percentage rollout (start at 20%), check reviews and uninstalls for two days, then 100%.

## 4. Measure

- Dashboard, Store listing, Google Analytics: opt in once. Export the numbers monthly, the store keeps them for a limited time.
- Tag every shared link: ?utm_source=linkedin&utm_medium=post&utm_campaign=v0-2
