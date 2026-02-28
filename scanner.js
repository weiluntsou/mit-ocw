// scanner.js — MIT OCW course page fetcher and parser
// Exported as a plain script (no ES module syntax) loaded in popup.html

'use strict';

// ─── Fetch Helpers ────────────────────────────────────────────────────────────

async function fetchDoc(url) {
    try {
        // NOTE: OCW's CDN (Fastly) checks User-Agent and returns a minimal 3 KB
        // 404-shell page for requests without a recognizable browser UA.
        // Always send a valid Chrome UA so the CDN serves the real HTML.
        const res = await fetch(url, {
            credentials: 'omit',
            headers: {
                'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36'
            }
        });
        if (!res.ok) {
            console.warn(`[scanner] HTTP ${res.status} for ${url}`);
            return null;
        }
        const html = await res.text();
        // Sanity check: if OCW returns a tiny page it's likely a CDN block / 404
        if (html.length < 5000) {
            console.warn(`[scanner] Suspiciously small response (${html.length} bytes) for ${url}`);
            return null;
        }
        return new DOMParser().parseFromString(html, 'text/html');
    } catch (e) {
        console.warn(`[scanner] Fetch failed for ${url}:`, e);
        return null;
    }
}

/**
 * Normalize any OCW URL to the course base URL ending with '/'
 * e.g. https://ocw.mit.edu/courses/6-006-introduction-to-algorithms-spring-2020/pages/calendar/
 *   → https://ocw.mit.edu/courses/6-006-introduction-to-algorithms-spring-2020/
 */
function normalizeCourseBase(url) {
    const m = url.match(/^(https?:\/\/ocw\.mit\.edu\/courses\/[^/?#]+\/)/i);
    return m ? m[1] : null;
}

// ─── Meta Parser ──────────────────────────────────────────────────────────────

/**
 * Parse course metadata from the main course landing page.
 * Uses <h5> sidebar labels: Instructors, Departments, As Taught In, Level
 */
function parseMeta(doc, courseUrl) {
    if (!doc) return { title: '', courseUrl, instructors: '', term: '', level: '', department: '' };

    const h1 = doc.querySelector('h1');
    const title = h1 ? h1.textContent.trim() : '';

    const h5Els = Array.from(doc.querySelectorAll('h5'));
    let instructors = '';
    let term = '';
    let level = '';
    let department = '';

    // Helper: get the trimmed text of the next sibling(s) until next h5
    function siblingText(h5el) {
        let el = h5el.nextElementSibling;
        const parts = [];
        while (el && el.tagName !== 'H5') {
            const t = el.textContent.trim().replace(/\s+/g, ' ');
            if (t) parts.push(t);
            el = el.nextElementSibling;
        }
        return parts.join(' | ');
    }

    for (const h5 of h5Els) {
        const label = h5.textContent.trim().toLowerCase();
        const next = h5.nextElementSibling;

        if (label.startsWith('instructor')) {
            // Collect all <a> text or full text
            const links = next ? Array.from(next.querySelectorAll('a')).map(a => a.textContent.trim()).filter(Boolean) : [];
            instructors = links.length ? links.join(', ') : (next ? next.textContent.trim().replace(/\s+/g, ' ') : '');
        } else if (label.includes('taught in')) {
            term = next ? next.textContent.trim().replace(/\s+/g, ' ') : siblingText(h5);
        } else if (label === 'level') {
            const a = next ? next.querySelector('a') : null;
            level = a ? a.textContent.trim() : (next ? next.textContent.trim() : '');
        } else if (label.startsWith('department')) {
            const a = next ? next.querySelector('a') : null;
            department = a ? a.textContent.trim() : (next ? next.textContent.trim().replace(/\s+/g, ' ') : '');
        }
    }

    return { title, courseUrl, instructors, term, level, department };
}

// ─── Calendar Parser ──────────────────────────────────────────────────────────

/**
 * Parse the /pages/calendar/ page.
 *
 * OCW 6.006 calendar uses:
 *   <table>
 *     <thead><tr><th>Week</th><th>Lectures</th><th>Recitations</th>
 *                <th>Problem Sessions</th><th>Key Dates</th></tr></thead>
 *     <tr>
 *       <td><p>1</p></td>
 *       <td><p>Lecture 1: Introduction</p><p>Lecture 2: Data Structures</p></td>
 *       <td><p>Recitation 1</p><p>Recitation 2</p></td>
 *       <td><p>Problem Session 1</p></td>
 *       <td><p>Problem Set 0 Due</p></td>
 *     </tr>
 *     ...
 *   </table>
 *
 * Returns Array<WeekEntry> where WeekEntry = {
 *   number: int,
 *   lectureLines: string[],    // raw lecture title strings from calendar
 *   recitationLines: string[], // raw recitation strings
 *   keyDates: string[],        // "Problem Set N Due", "Quiz N", "Final Exam", etc.
 * }
 */
function parseCalendar(doc) {
    if (!doc) return [];

    const weeks = [];
    const tables = doc.querySelectorAll('table');

    if (tables.length === 0) return weeks;

    const table = tables[0]; // Primary calendar table
    const rows = Array.from(table.querySelectorAll('tr'));

    // Determine column mapping from header row
    let colWeek = 0, colLectures = 1, colRecitations = 2, colKeyDates = 4;

    const headerRow = table.querySelector('thead tr, tr:first-child');
    if (headerRow) {
        const headers = Array.from(headerRow.querySelectorAll('th, td')).map((th, i) => ({
            idx: i,
            text: th.textContent.trim().toLowerCase()
        }));
        headers.forEach(({ idx, text }) => {
            if (text.includes('week') || text.match(/^#?$/)) colWeek = idx;
            else if (text.includes('lecture')) colLectures = idx;
            else if (text.includes('recitat')) colRecitations = idx;
            else if (text.includes('key') || text.includes('date') || text.includes('due')) colKeyDates = idx;
        });
    }

    for (const row of rows) {
        const cells = Array.from(row.querySelectorAll('td'));
        if (cells.length < 2) continue;

        const weekCell = cells[colWeek];
        if (!weekCell) continue;

        const weekText = weekCell.textContent.trim().replace(/\s+/g, ' ');
        const weekNum = parseInt(weekText);
        if (isNaN(weekNum) || weekNum < 1 || weekNum > 52) continue;

        const getCellLines = (idx) => {
            if (!cells[idx]) return [];
            const el = cells[idx];
            // Get text from <p> children, or fall back to textContent
            const ps = el.querySelectorAll('p');
            if (ps.length > 0) {
                return Array.from(ps).map(p => p.textContent.trim()).filter(Boolean);
            }
            return el.textContent.trim().split('\n').map(s => s.trim()).filter(Boolean);
        };

        weeks.push({
            number: weekNum,
            lectureLines: getCellLines(colLectures),
            recitationLines: getCellLines(colRecitations),
            keyDates: getCellLines(colKeyDates)
        });
    }

    return weeks;
}

// ─── Lecture Notes Parser ─────────────────────────────────────────────────────

/**
 * Parse /pages/lecture-notes/ page.
 * Links in <main> that match "Lecture N: ..." or "Recitation N notes (PDF)"
 *
 * Returns {
 *   lectures: Array<{ number, title, url }>,
 *   recitations: Array<{ number, title, url }>
 * }
 */
function parseLectureNotes(doc, baseUrl) {
    if (!doc) return { lectures: [], recitations: [] };

    const lectures = [];
    const recitations = [];
    const seen = new Set();

    const main = doc.querySelector('main') || doc.body;
    const links = Array.from(main.querySelectorAll('a[href]'));

    for (const link of links) {
        const rawHref = link.getAttribute('href');
        const text = link.textContent.replace(/\s+/g, ' ').trim();
        if (!text || !rawHref) continue;

        // Build absolute URL
        let url;
        try {
            url = rawHref.startsWith('http') ? rawHref : new URL(rawHref, 'https://ocw.mit.edu').href;
        } catch { continue; }

        if (seen.has(url)) continue;
        seen.add(url);

        // Lecture match: "Lecture N: Title notes (PDF)"
        const lecM = text.match(/^Lecture\s+(\d+)[:\s](.+)/i);
        if (lecM) {
            const num = parseInt(lecM[1]);
            const title = lecM[2].replace(/\s*notes?\s*\(PDF.*\)\s*$/i, '').trim()
                || `Lecture ${num}`;
            lectures.push({ number: num, title: `Lecture ${num}: ${title}`, url });
            continue;
        }

        // Recitation match: "Recitation N notes (PDF)"
        const recM = text.match(/^Recitation\s+(\d+)/i);
        if (recM) {
            const num = parseInt(recM[1]);
            const title = `Recitation ${num}`;
            recitations.push({ number: num, title, url });
        }
    }

    lectures.sort((a, b) => a.number - b.number);
    recitations.sort((a, b) => a.number - b.number);

    return { lectures, recitations };
}

// ─── Assignments Parser ───────────────────────────────────────────────────────

/**
 * Parse /pages/assignments/ page.
 * Finds links matching "Problem Set N Questions/Template/Solutions (PDF|ZIP)"
 *
 * Returns Array<{
 *   number, title,
 *   questionsUrl, templateUrl, solutionsUrl
 * }>
 */
function parseAssignments(doc, baseUrl) {
    if (!doc) return [];

    const psMap = new Map();
    const main = doc.querySelector('main') || doc.body;
    const links = Array.from(main.querySelectorAll('a[href]'));

    for (const link of links) {
        const rawHref = link.getAttribute('href');
        const text = link.textContent.replace(/\s+/g, ' ').trim();
        if (!text || !rawHref) continue;

        let url;
        try {
            url = rawHref.startsWith('http') ? rawHref : new URL(rawHref, 'https://ocw.mit.edu').href;
        } catch { continue; }

        // Match "Problem Set N Questions/Template/Solutions ..."
        const m = text.match(/Problem\s+Set\s+(\d+)\s+(Questions?|Template|Solutions?)/i);
        if (!m) continue;

        const num = parseInt(m[1]);
        const kind = m[2].toLowerCase();

        if (!psMap.has(num)) {
            psMap.set(num, {
                number: num,
                title: `Problem Set ${num}`,
                questionsUrl: null,
                templateUrl: null,
                solutionsUrl: null
            });
        }

        const ps = psMap.get(num);
        if (kind.startsWith('question')) ps.questionsUrl = url;
        else if (kind.startsWith('template')) ps.templateUrl = url;
        else if (kind.startsWith('solution')) ps.solutionsUrl = url;
    }

    return Array.from(psMap.values()).sort((a, b) => a.number - b.number);
}

// ─── Due Date Calculation ─────────────────────────────────────────────────────

/**
 * Add N weeks (in days) to a YYYY-MM-DD string.
 * Returns YYYY-MM-DD.
 */
function addWeeks(dateStr, n) {
    if (!dateStr) return null;
    const d = new Date(dateStr + 'T00:00:00');
    d.setDate(d.getDate() + n * 7);
    return d.toISOString().slice(0, 10);
}

/**
 * Extract quiz/exam info from all week lines (keyDates + lectureLines).
 * Some OCW courses put "Final Exam" in the Lectures column.
 * Returns { quiz: string|null, exam: string|null }
 */
function extractQuizExam(keyDates, lectureLines = []) {
    let quiz = null;
    let exam = null;
    const allLines = [...keyDates, ...lectureLines];
    for (const line of allLines) {
        if (/Final Exam/i.test(line)) {
            exam = 'Final Exam';
        } else if (/Midterm/i.test(line)) {
            exam = line.replace(/\s+/g, ' ').trim();
        } else if (/Quiz\s+\d+\b/i.test(line) && !/Review/i.test(line)) {
            const qm = line.match(/(Quiz\s+\d+)/i);
            if (qm) quiz = qm[1];
        }
    }
    return { quiz, exam };
}

/**
 * Extract "Problem Set N" number from keyDates lines.
 */
function extractProblemSetNumber(keyDates) {
    for (const line of keyDates) {
        const m = line.match(/Problem\s+Set\s+(\d+)\s+Due/i);
        if (m) return parseInt(m[1]);
    }
    return null;
}

// ─── Merge & Build Weeks ──────────────────────────────────────────────────────

/**
 * Build the final merged week data structure.
 *
 * Each week gets:
 *   - lectures: [{number, title, url}]  (from lecture notes page, filtered by week)
 *   - recitations: [{number, title, url}] (same)
 *   - problemSet: {number, title, questionsUrl, templateUrl, solutionsUrl, dueDate} | null
 *   - quiz: { title, dueDate } | null
 *   - exam: { title, dueDate } | null
 *
 * Lecture-to-week mapping: parse week's lectureLines for "Lecture N: ..."
 *   → extract lecture numbers → look up URLs from parseLectureNotes result
 */
function buildWeeks(calendarWeeks, lectureData, problemSets, startDate) {
    // Build lookup maps
    const lecMap = new Map(lectureData.lectures.map(l => [l.number, l]));
    const recMap = new Map(lectureData.recitations.map(r => [r.number, r]));
    const psMap = new Map(problemSets.map(p => [p.number, p]));

    return calendarWeeks.map(week => {
        // Parse lecture numbers from "Lecture N: ..." lines in the calendar
        const lectures = week.lectureLines
            .map(line => {
                const m = line.match(/Lecture\s+(\d+)[:\s]/i);
                if (!m) return null;
                const num = parseInt(m[1]);
                return lecMap.get(num) || { number: num, title: line, url: null };
            })
            .filter(Boolean);

        // Parse recitation numbers
        const recitations = week.recitationLines
            .map(line => {
                const m = line.match(/Recitation\s+(\d+)/i);
                if (!m) return null;
                const num = parseInt(m[1]);
                return recMap.get(num) || { number: num, title: `Recitation ${num}`, url: null };
            })
            .filter(Boolean);

        // Due date for this week's graded items
        const dueDate = startDate ? addWeeks(startDate, week.number) : null;
        const dueDateDisplay = dueDate || '(No start date set)';

        // Problem set
        const psNum = extractProblemSetNumber(week.keyDates);
        let problemSet = null;
        if (psNum !== null) {
            const ps = psMap.get(psNum) || { number: psNum, title: `Problem Set ${psNum}`, questionsUrl: null, templateUrl: null, solutionsUrl: null };
            problemSet = { ...ps, dueDate: dueDateDisplay };
        }

        // Quiz / Exam — also check lectureLines (some courses place "Final Exam" there)
        const { quiz, exam } = extractQuizExam(week.keyDates, week.lectureLines);

        return {
            number: week.number,
            lectureLines: week.lectureLines,
            recitationLines: week.recitationLines,
            keyDates: week.keyDates,
            lectures,
            recitations,
            problemSet,
            quiz: quiz ? { title: quiz, dueDate: dueDateDisplay } : null,
            exam: exam ? { title: exam, dueDate: dueDateDisplay } : null
        };
    });
}

// ─── Main Scan Function ───────────────────────────────────────────────────────

/**
 * Main entry point. Scans an MIT OCW course.
 *
 * @param {string} courseUrl   - Any URL under the OCW course
 * @param {string} startDate   - YYYY-MM-DD personal start date (may be '')
 * @param {Function} onProgress - Called with progress message strings
 * @returns {Promise<CourseData>}
 */
async function scanCourse(courseUrl, startDate, onProgress = () => { }) {
    const base = normalizeCourseBase(courseUrl);
    if (!base) throw new Error('Not a valid MIT OCW course URL.\nExpected: https://ocw.mit.edu/courses/<slug>/');

    onProgress('📡 Fetching course main page...');
    const mainDoc = await fetchDoc(base);
    if (!mainDoc) throw new Error('Could not fetch the course main page. Check your internet connection.');

    const meta = parseMeta(mainDoc, base);
    onProgress(`✅ Course: ${meta.title || base}`);

    onProgress('📅 Fetching calendar...');
    const calDoc = await fetchDoc(base + 'pages/calendar/');
    const calendarWeeks = parseCalendar(calDoc);
    onProgress(`✅ Found ${calendarWeeks.length} weeks in calendar`);

    onProgress('📚 Fetching lecture notes...');
    const lecDoc = await fetchDoc(base + 'pages/lecture-notes/');
    const lectureData = parseLectureNotes(lecDoc, base);
    onProgress(`✅ Found ${lectureData.lectures.length} lectures, ${lectureData.recitations.length} recitations`);

    onProgress('📝 Fetching assignments...');
    const assignDoc = await fetchDoc(base + 'pages/assignments/');
    const problemSets = parseAssignments(assignDoc, base);
    onProgress(`✅ Found ${problemSets.length} problem sets`);

    onProgress('🔧 Merging data...');
    const weeks = buildWeeks(calendarWeeks, lectureData, problemSets, startDate || '');

    // All public lecture note URLs for NotebookLM
    const allLectureUrls = lectureData.lectures
        .map(l => l.url)
        .filter(Boolean);

    onProgress('🎉 Scan complete!');

    return { meta, weeks, allLectureUrls };
}

// Export to global scope for use in popup.js (loaded as plain <script>)
window.OCWScanner = { scanCourse, normalizeCourseBase };
