// background.js - Service Worker for MIT OCW Sync (MV3)
// Minimal service worker; main logic runs in popup context.

chrome.runtime.onInstalled.addListener(() => {
  console.log('[MIT OCW Sync] Extension installed.');
});
