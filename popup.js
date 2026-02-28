// popup.js — Main popup logic for MIT OCW Sync
'use strict';

// ─── DOM References ───────────────────────────────────────────────────────────
const urlBanner = document.getElementById('url-banner');
const urlText = document.getElementById('url-text');
const urlStatus = document.getElementById('url-status');

const apiKeyInput = document.getElementById('api-key');
const startDateInput = document.getElementById('start-date');
const saveSettingsBtn = document.getElementById('btn-save');

const scanBtn = document.getElementById('btn-scan');
const copyLinksBtn = document.getElementById('btn-copy-links');

const progressArea = document.getElementById('progress-area');
const logList = document.getElementById('log-list');
const statusDot = document.getElementById('status-dot');
const statusText = document.getElementById('status-text');

const obsidianPort = document.getElementById('obsidian-port');
const portSaveBtn = document.getElementById('btn-save-port');

// ─── State ────────────────────────────────────────────────────────────────────
let currentCourseUrl = '';
let lastScanData = null;   // stores the CourseData from the last scan
let obsidianApiKey = '';
let obsidianPortNum = 27124;
let courseStartDate = '';

// ─── Init ─────────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
    await loadSettings();
    await detectCurrentTab();
    setupEventListeners();
});

async function loadSettings() {
    const data = await chrome.storage.local.get(['apiKey', 'startDate', 'obsidianPort']);
    obsidianApiKey = data.apiKey || '';
    courseStartDate = data.startDate || '';
    obsidianPortNum = data.obsidianPort || 27124;

    apiKeyInput.value = obsidianApiKey;
    startDateInput.value = courseStartDate;
    obsidianPort.value = obsidianPortNum;
}

async function detectCurrentTab() {
    try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (!tab?.url) return;

        currentCourseUrl = tab.url;
        urlText.textContent = currentCourseUrl.length > 60
            ? '…' + currentCourseUrl.slice(-55)
            : currentCourseUrl;

        const base = window.OCWScanner.normalizeCourseBase(tab.url);
        if (base) {
            urlStatus.textContent = '✅ MIT OCW course detected';
            urlStatus.className = 'url-ok';
            urlBanner.classList.add('valid');
            scanBtn.disabled = false;
            copyLinksBtn.disabled = false;
        } else {
            urlStatus.textContent = '⚠️ Not an MIT OCW course page';
            urlStatus.className = 'url-warn';
            urlBanner.classList.add('invalid');
            scanBtn.disabled = true;
            copyLinksBtn.disabled = true;
        }
    } catch (e) {
        urlStatus.textContent = '⚠️ Could not detect current tab';
    }
}

// ─── Event Listeners ──────────────────────────────────────────────────────────
function setupEventListeners() {
    saveSettingsBtn.addEventListener('click', saveSettings);
    portSaveBtn.addEventListener('click', savePort);
    scanBtn.addEventListener('click', handleScan);
    copyLinksBtn.addEventListener('click', handleCopyLinks);
}

async function saveSettings() {
    obsidianApiKey = apiKeyInput.value.trim();
    courseStartDate = startDateInput.value.trim();
    await chrome.storage.local.set({ apiKey: obsidianApiKey, startDate: courseStartDate });
    flashButton(saveSettingsBtn, '✅ Saved!');
}

async function savePort() {
    const p = parseInt(obsidianPort.value);
    if (isNaN(p) || p < 1 || p > 65535) {
        obsidianPort.classList.add('error');
        setTimeout(() => obsidianPort.classList.remove('error'), 1500);
        return;
    }
    obsidianPortNum = p;
    await chrome.storage.local.set({ obsidianPort: p });
    flashButton(portSaveBtn, '✅ Saved!');
}

// ─── Scan Handler ─────────────────────────────────────────────────────────────
async function handleScan() {
    if (!obsidianApiKey) {
        setStatus('error', '⚠️ No Obsidian API key. Please enter it in Settings first.');
        return;
    }

    clearLog();
    setStatus('running', 'Scanning…');
    setScanBusy(true);
    progressArea.classList.add('visible');

    try {
        // 1. Scan the course
        const courseData = await window.OCWScanner.scanCourse(
            currentCourseUrl,
            courseStartDate,
            (msg) => addLog(msg)
        );

        lastScanData = courseData;

        // 2. Build the Obsidian note
        const today = new Date().toISOString().slice(0, 10);
        const { notePath, markdown } = window.OCWNoteBuilder.buildObsidianNote(
            courseData, courseStartDate, today
        );
        addLog(`📝 Building note: ${notePath}`);

        // 3. Push to Obsidian
        addLog('🔌 Sending to Obsidian…');
        await pushToObsidian(notePath, markdown);

        addLog(`✅ Note saved to Obsidian: ${notePath}`);
        setStatus('success', `✅ Synced! Note: ${notePath}`);

    } catch (err) {
        addLog(`❌ Error: ${err.message}`);
        setStatus('error', `❌ ${err.message}`);
    } finally {
        setScanBusy(false);
    }
}

// ─── Copy Links Handler ───────────────────────────────────────────────────────
async function handleCopyLinks() {
    if (!lastScanData) {
        // Try to do a quick scan for URLs only
        try {
            setScanBusy(true);
            clearLog();
            progressArea.classList.add('visible');
            addLog('📡 Fetching lecture notes page for URLs…');
            const courseData = await window.OCWScanner.scanCourse(
                currentCourseUrl,
                courseStartDate,
                (msg) => addLog(msg)
            );
            lastScanData = courseData;
        } catch (e) {
            addLog(`❌ ${e.message}`);
            setStatus('error', e.message);
            setScanBusy(false);
            return;
        } finally {
            setScanBusy(false);
        }
    }

    const urls = lastScanData.allLectureUrls;
    if (!urls.length) {
        setStatus('error', '⚠️ No lecture URLs found. Try scanning first.');
        return;
    }

    try {
        await navigator.clipboard.writeText(urls.join('\n'));
        flashButton(copyLinksBtn, '✅ Copied!');
        setStatus('success', `✅ Copied ${urls.length} lecture URLs to clipboard`);
    } catch (e) {
        setStatus('error', '❌ Clipboard write failed');
    }
}

// ─── Obsidian REST API ────────────────────────────────────────────────────────

/**
 * Obsidian Local REST API connection guide:
 *   - HTTPS on port 27124 (default, but self-signed cert causes browser fetch to fail)
 *   - HTTP  on port 27123 (enable in plugin settings: "Enable Non-SSL Server")
 *
 * Strategy: try HTTP first (27123), then HTTPS (27124).
 * If both fail, show a detailed troubleshooting message.
 */
async function pushToObsidian(notePath, markdown) {
    const encodedPath = notePath.split('/').map(encodeURIComponent).join('/');

    // Build candidate URL list based on configured port
    const candidates = [];
    if (obsidianPortNum === 27124) {
        // Default: try HTTP 27123 first, then HTTPS 27124
        candidates.push(`http://127.0.0.1:27123/vault/${encodedPath}`);
        candidates.push(`https://127.0.0.1:27124/vault/${encodedPath}`);
    } else {
        // User configured a custom port — try their port with HTTP, then HTTPS
        candidates.push(`http://127.0.0.1:${obsidianPortNum}/vault/${encodedPath}`);
        candidates.push(`https://127.0.0.1:${obsidianPortNum}/vault/${encodedPath}`);
    }

    let lastErr = null;
    for (const url of candidates) {
        try {
            const res = await fetch(url, {
                method: 'PUT',
                headers: {
                    'Authorization': `Bearer ${obsidianApiKey}`,
                    'Content-Type': 'text/markdown'
                },
                body: markdown
            });

            if (res.ok || res.status === 204) return; // success

            const body = await res.text().catch(() => '');
            // 401 = wrong API key, 404 = vault path issue — both are definitive errors, don't retry
            if (res.status === 401) throw new Error(`Obsidian API: Unauthorized (401). Please check your API Key.`);
            if (res.status === 404) throw new Error(`Obsidian API: Vault path not found (404). Is the vault open?`);
            lastErr = new Error(`Obsidian API error ${res.status}: ${body.slice(0, 120)}`);
        } catch (e) {
            if (e.message.startsWith('Obsidian API')) throw e; // re-throw definitive errors
            lastErr = e;
        }
    }

    // All attempts failed — provide helpful guidance
    throw new Error(
        `Cannot connect to Obsidian Local REST API.\n\n` +
        `Tried: ${candidates.join(' and ')}\n\n` +
        `Checklist:\n` +
        `1. Is Obsidian running?\n` +
        `2. Is the "Local REST API" plugin enabled in Obsidian?\n` +
        `3. In the plugin settings, enable \"Enable Non-SSL Server\" (HTTP port 27123).\n` +
        `4. Verify your API Key in the extension settings matches the plugin.`
    );
}

// ─── UI Helpers ───────────────────────────────────────────────────────────────
function addLog(msg) {
    const li = document.createElement('li');
    li.textContent = msg;
    logList.appendChild(li);
    logList.scrollTop = logList.scrollHeight;
}

function clearLog() {
    logList.innerHTML = '';
}

function setStatus(type, msg) {
    statusText.textContent = msg;
    statusDot.className = 'dot ' + type;
}

function setScanBusy(busy) {
    scanBtn.disabled = busy;
    copyLinksBtn.disabled = busy;
    scanBtn.textContent = busy ? '⏳ Scanning…' : '🔍 Deep Scan & Sync to Obsidian';
}

function flashButton(btn, text) {
    const orig = btn.textContent;
    btn.textContent = text;
    btn.classList.add('flash');
    setTimeout(() => {
        btn.textContent = orig;
        btn.classList.remove('flash');
    }, 2000);
}
