// Service worker. Zero contact with page content: no content scripts, no host access to linkedin.com.
// Chrome hands over the text you highlighted when you pick the menu item. Nothing else is read.

const MENU_ID = 'touch-base-draft';

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: MENU_ID,
    title: 'Draft a comment with touch-base',
    contexts: ['selection'],
  });
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== MENU_ID || !info.selectionText) return;
  // Open first, inside the user gesture, then hand over the text.
  if (tab?.windowId !== undefined) chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => {});
  chrome.storage.session.set({ incoming: { text: info.selectionText, at: Date.now() } });
});
