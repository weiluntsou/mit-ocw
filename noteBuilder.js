// noteBuilder.js — Build the Obsidian Markdown note from scanned OCW course data
'use strict';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function md(text) {
    return (text || '').replace(/\|/g, '\\|');
}

function link(title, url) {
    if (!url) return md(title);
    return `[${md(title)}](${url})`;
}

function fmtDate(d) {
    return d || '—';
}

// Extract course code from title (e.g. "6.006 Introduction to Algorithms" → "6.006")
function extractCourseCode(title, courseUrl) {
    // From title: starts with digit(s)
    const titleM = title.match(/^(\d+\.\d+\w*)/);
    if (titleM) return titleM[1];
    // From URL slug: e.g. 6-006-introduction-to-algorithms-spring-2020 → 6.006
    const slugM = courseUrl.match(/courses\/(\d+)-(\d+[a-z]*)-/i);
    if (slugM) return `${slugM[1]}.${slugM[2]}`;
    return title.split(' ')[0];
}

// Sanitize a string for use as an Obsidian note filename
function safeName(str) {
    return str.replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, '_').slice(0, 80);
}

// ─── Section Builders ─────────────────────────────────────────────────────────

function buildFrontmatter(meta, startDate, syncDate) {
    const instructors = Array.isArray(meta.instructors)
        ? meta.instructors.join(', ')
        : (meta.instructors || '');

    return [
        '---',
        `course: "${meta.title || 'MIT OCW Course'}"`,
        `course_url: "${meta.courseUrl}"`,
        `instructors: "${instructors}"`,
        `term: "${meta.term || ''}"`,
        `level: "${meta.level || ''}"`,
        `department: "${meta.department || ''}"`,
        `start_date: "${startDate || ''}"`,
        `synced: "${syncDate}"`,
        '---',
        ''
    ].join('\n');
}

function buildWeeklySchedule(weeks) {
    const rows = [];

    for (const week of weeks) {
        // Lectures (no due date)
        for (const lec of week.lectures) {
            const label = lec.url ? `[${md(lec.title)}](${lec.url})` : md(lec.title);
            rows.push(`| ${week.number} | Lecture | ${label} | — |`);
        }
        // Recitations (no due date)
        for (const rec of week.recitations) {
            const label = rec.url ? `[${md(rec.title)}](${rec.url})` : md(rec.title);
            rows.push(`| ${week.number} | Recitation | ${label} | — |`);
        }
        // Problem Set
        if (week.problemSet) {
            const ps = week.problemSet;
            const label = ps.questionsUrl
                ? `[${md(ps.title)}](${ps.questionsUrl})`
                : md(ps.title);
            rows.push(`| ${week.number} | Problem Set | ${label} | ${fmtDate(ps.dueDate)} |`);
        }
        // Quiz
        if (week.quiz) {
            rows.push(`| ${week.number} | Quiz | ${md(week.quiz.title)} | ${fmtDate(week.quiz.dueDate)} |`);
        }
        // Exam
        if (week.exam) {
            rows.push(`| ${week.number} | Exam | ${md(week.exam.title)} | ${fmtDate(week.exam.dueDate)} |`);
        }
    }

    return [
        '## 📅 Weekly Schedule',
        '',
        '| Week | Type | Task | Calculated Due Date |',
        '| :--- | :--- | :--- | :------------------ |',
        ...rows,
        ''
    ].join('\n');
}

function buildWeeklySummary(weeks) {
    const rows = [];

    for (const week of weeks) {
        const topicTitles = week.lectures.map(l => {
            // Strip "Lecture N: " prefix for brevity
            return l.title.replace(/^Lecture\s+\d+[:.\s]*/i, '').trim() || l.title;
        }).join(', ') || '—';

        const psCell = week.problemSet
            ? (week.problemSet.questionsUrl
                ? `[${md(week.problemSet.title)}](${week.problemSet.questionsUrl})`
                : md(week.problemSet.title))
            : '—';

        const examCell = week.exam ? md(week.exam.title)
            : week.quiz ? md(week.quiz.title)
                : '—';

        const dueCell = (week.problemSet || week.quiz || week.exam)
            ? fmtDate((week.problemSet || week.quiz || week.exam).dueDate)
            : '—';

        rows.push(`| ${week.number} | ${md(topicTitles)} | ${psCell} | ${examCell} | ${dueCell} |`);
    }

    return [
        '## 📊 Weekly Key Points Summary',
        '',
        '| Week | Lecture Topics | Problem Set | Quiz / Exam | Calculated Due Date |',
        '| :--- | :------------- | :---------- | :---------- | :------------------ |',
        ...rows,
        ''
    ].join('\n');
}

function buildNotebookLMLinks(allLectureUrls) {
    if (!allLectureUrls.length) {
        return [
            '## 📒 NotebookLM Source Links',
            '',
            '> No lecture note URLs were found during scan.',
            ''
        ].join('\n');
    }

    return [
        '## 📒 NotebookLM Source Links',
        '',
        '> **How to use:** Copy the URLs below → Go to [NotebookLM](https://notebooklm.google.com/) → Add Source → Website → paste each URL.',
        '> *(Only publicly accessible OCW resource page URLs are included.)*',
        '',
        '```',
        ...allLectureUrls,
        '```',
        ''
    ].join('\n');
}

function buildNotebookLMPrompts(meta, weeks) {
    const sections = ['## 🎬 NotebookLM Video Script Prompt', ''];
    sections.push('> **How to use:** Add the Lecture Note sources above to your NotebookLM notebook, then paste each week\'s prompt into the chat.');
    sections.push('');
    sections.push('```');

    for (const week of weeks) {
        if (!week.lectures.length && !week.recitations.length && !week.problemSet) continue;

        const topicList = week.lectures.map(l => {
            const clean = l.title.replace(/^Lecture\s+\d+[:.\s]*/i, '').replace(/\s*notes?\s*$/i, '').trim();
            return `  - $${clean}$`;
        });

        const lecNotesList = week.lectures.map(l => `  - ${l.title}`);
        const recNotesList = week.recitations.map(r => `  - ${r.title}`);

        const psLine = week.problemSet
            ? `  - ${week.problemSet.title} (Due: ${week.problemSet.dueDate})`
            : '  - (No problem set this week)';

        const quizLine = week.quiz ? `\nQuiz: ${week.quiz.title}` : '';
        const examLine = week.exam ? `\nExam: ${week.exam.title}` : '';

        // Study period (week N: startDay → endDay)
        // We show the calculated due date as end and (due - 7 days) as start
        const dueDate = (week.problemSet || week.quiz || week.exam)?.dueDate;
        const studyPeriodLine = dueDate && dueDate !== '(No start date set)'
            ? `Study Period: ${addWeeksDisplay(dueDate, -1)} → ${dueDate}`
            : `Week ${week.number}`;

        sections.push([
            '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━',
            `📌 PROMPT FOR: Week ${week.number}`,
            '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━',
            '',
            'Role: Professional Instructional Designer & Senior Teaching Assistant.',
            '',
            `Task: Generate an 8–12 minute Educational Video Overview based on the`,
            `"${meta.title}" curriculum.`,
            '',
            '───────────────────────────────────────',
            'Instructions for the Video Engine:',
            '───────────────────────────────────────',
            '',
            `Scope: Focus exclusively on the content for [Week ${week.number}].`,
            '',
            'Narration Style: Use clear, academic, yet engaging English. Avoid overly',
            'robotic phrasing. Use phrases like "Let\'s dive into...", "Consider this',
            'analogy...", and "The takeaway here is...".',
            '',
            'Structure & Visual Emphasis:',
            '',
            '  🎬 Introduction (1 min):',
            '     Start with a high-level real-world problem that motivates this week\'s content.',
            '     Introduce the Weekly Topics listed below.',
            '',
            '  📚 Deep Dive (5–6 mins):',
            '     For each topic below, explain:',
            '       1. The Mechanism — what it is and how it works',
            '       2. The Impact — why it matters for algorithms/real-world performance',
            '     Use the provided lecture notes to reference specific details, pseudocode, or proofs.',
            '',
            '  💬 Critical Thinking Section (2–3 mins):',
            '     Pose a problem-solving challenge relevant to this week\'s topics.',
            '     Instead of giving direct answers, provide a Decision Matrix:',
            '       "When choosing between approaches, consider these 3 factors..."',
            '',
            '  📝 Problem Set Guidance (1–2 mins):',
            '     Explicitly mention the Problem Set listed below.',
            '     Walk through what type of problems to expect and highlight common pitfalls.',
            '',
            '  🎯 Wrap-up (1 min):',
            '     Synthesize the key concepts into a "Big Picture" summary.',
            '',
            'Technical Constraints:',
            '  - Ground every explanation in the uploaded lecture notes in this notebook.',
            '  - If notes discuss specific algorithms or pseudocode, highlight those details.',
            '  - Maintain pacing that allows complex concepts to be absorbed.',
            '  - Use $technical terms$ wherever you reference core concepts.',
            '',
            '───────────────────────────────────────',
            'Input Data for this Video:',
            '───────────────────────────────────────',
            '',
            `Week: ${week.number}`,
            `${studyPeriodLine}`,
            '',
            'Lecture Topics:',
            ...(topicList.length ? topicList : ['  - (See lecture notes)']),
            '',
            'Lecture Notes:',
            ...(lecNotesList.length ? lecNotesList : ['  - (None linked)']),
            '',
            'Recitation Notes:',
            ...(recNotesList.length ? recNotesList : ['  - (None for this week)']),
            '',
            'Problem Set:',
            psLine,
            ...(quizLine ? [quizLine] : []),
            ...(examLine ? [examLine] : []),
            ''
        ].join('\n'));
    }

    sections.push('```');
    sections.push('');
    return sections.join('\n');
}

// Helper: subtract weeks from a date string
function addWeeksDisplay(dateStr, n) {
    try {
        const d = new Date(dateStr + 'T00:00:00');
        d.setDate(d.getDate() + n * 7);
        return d.toISOString().slice(0, 10);
    } catch { return ''; }
}

function buildMaterialDetails(weeks) {
    const lines = ['## 📖 Material Details', ''];

    for (const week of weeks) {
        // Lectures
        for (const lec of week.lectures) {
            lines.push(`### Week ${week.number} — ${lec.title}`);
            lines.push('');
            lines.push('- **Type**: Lecture');
            lines.push(`- **Week**: ${week.number}`);
            if (lec.url) lines.push(`- **Notes (PDF)**: [${md(lec.title)}](${lec.url})`);
            lines.push('');
            lines.push('---');
            lines.push('');
        }

        // Recitations
        for (const rec of week.recitations) {
            lines.push(`### Week ${week.number} — ${rec.title}`);
            lines.push('');
            lines.push('- **Type**: Recitation');
            lines.push(`- **Week**: ${week.number}`);
            if (rec.url) lines.push(`- **Notes (PDF)**: [${md(rec.title)}](${rec.url})`);
            lines.push('');
            lines.push('---');
            lines.push('');
        }

        // Problem Set
        if (week.problemSet) {
            const ps = week.problemSet;
            lines.push(`### Week ${week.number} — ${ps.title}`);
            lines.push('');
            lines.push('- **Type**: Problem Set');
            lines.push(`- **Week**: ${week.number}`);
            lines.push(`- **Calculated Due Date**: ${fmtDate(ps.dueDate)}`);
            if (ps.questionsUrl) lines.push(`- **Questions (PDF)**: [${md(ps.title)} Questions](${ps.questionsUrl})`);
            if (ps.templateUrl) lines.push(`- **Template (ZIP)**: [${md(ps.title)} Template](${ps.templateUrl})`);
            if (ps.solutionsUrl) lines.push(`- **Solutions (PDF)**: [${md(ps.title)} Solutions](${ps.solutionsUrl})`);
            lines.push('');
            lines.push('---');
            lines.push('');
        }

        // Quiz
        if (week.quiz) {
            lines.push(`### Week ${week.number} — ${week.quiz.title}`);
            lines.push('');
            lines.push('- **Type**: Quiz');
            lines.push(`- **Week**: ${week.number}`);
            lines.push(`- **Calculated Due Date**: ${fmtDate(week.quiz.dueDate)}`);
            lines.push('');
            lines.push('---');
            lines.push('');
        }

        // Exam
        if (week.exam) {
            lines.push(`### Week ${week.number} — ${week.exam.title}`);
            lines.push('');
            lines.push('- **Type**: Exam');
            lines.push(`- **Week**: ${week.number}`);
            lines.push(`- **Calculated Due Date**: ${fmtDate(week.exam.dueDate)}`);
            lines.push('');
            lines.push('---');
            lines.push('');
        }
    }

    return lines.join('\n');
}

// ─── Main Export ──────────────────────────────────────────────────────────────

/**
 * Build the complete Obsidian note markdown.
 *
 * @param {Object} courseData  - Result of scanCourse()
 * @param {string} startDate   - YYYY-MM-DD
 * @param {string} syncDate    - YYYY-MM-DD (today)
 * @returns {{ notePath: string, markdown: string }}
 */
function buildObsidianNote(courseData, startDate, syncDate) {
    const { meta, weeks, allLectureUrls } = courseData;

    const courseCode = extractCourseCode(meta.title, meta.courseUrl);
    const safeTitle = safeName(meta.title);
    const notePath = `MIT-OCW/${safeTitle}_Summary.md`;

    const parts = [
        buildFrontmatter(meta, startDate, syncDate),
        `# ${meta.title}\n`,
        `> 🔗 [View on MIT OCW](${meta.courseUrl})`,
        `> 📅 **Term:** ${meta.term || 'N/A'} | **Level:** ${meta.level || 'N/A'} | **Instructors:** ${Array.isArray(meta.instructors) ? meta.instructors.join(', ') : (meta.instructors || 'N/A')}`,
        '',
        '---',
        '',
        buildWeeklySchedule(weeks),
        '---',
        '',
        buildWeeklySummary(weeks),
        '---',
        '',
        buildNotebookLMLinks(allLectureUrls),
        '---',
        '',
        buildNotebookLMPrompts(meta, weeks),
        '---',
        '',
        buildMaterialDetails(weeks)
    ];

    return {
        notePath,
        markdown: parts.join('\n')
    };
}

window.OCWNoteBuilder = { buildObsidianNote };
