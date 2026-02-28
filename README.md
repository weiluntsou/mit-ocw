# MIT OCW Sync

> A Chrome Extension that deep-scans MIT OpenCourseWare course pages and syncs structured notes to Obsidian, with automatic due date calculation based on your personal start date.

---

## Features

- **Deep Scan** — Scans all materials in an MIT OCW course page (Lectures, Recitations, Problem Sets, Exams, Readings) and extracts titles, descriptions, and resource links.
- **Obsidian Sync** — Automatically creates a structured Markdown note in your Obsidian vault via the [Obsidian Local REST API](https://github.com/coddingtonbear/obsidian-local-rest-api) plugin.
- **Auto Due Date Calculation** — Given a personal start date you configure, the extension calculates a recommended completion date for each weekly Problem Set (e.g., Week 1 = Start Date + 7 days, Week 2 = Start Date + 14 days, etc.).
- **Copy Lecture Links** — One-click copy of all external lecture / reading URLs to your clipboard, formatted for pasting directly into NotebookLM.
- **NotebookLM Integration** — Generates a ready-to-paste video script prompt for [Google NotebookLM](https://notebooklm.google.com/).

---

## Requirements

| Requirement     | Details                                                                                  |
| :-------------- | :--------------------------------------------------------------------------------------- |
| Browser         | Google Chrome (Manifest V3)                                                              |
| Target Site     | `https://ocw.mit.edu`                                                                    |
| Obsidian Plugin | [Local REST API](https://obsidian.md/plugins?id=obsidian-local-rest-api) must be running |

---

## Installation (Developer Mode)

1. Clone or download this repository.
2. Open Chrome → `chrome://extensions/`
3. Enable **Developer mode** (top-right toggle).
4. Click **Load unpacked** → select this project folder.
5. The extension icon will appear in your toolbar.

---

## Setup

1. Install and enable the **Obsidian Local REST API** plugin in Obsidian.
2. Copy the **API Key** from the plugin settings.
3. Click the MIT OCW Sync extension icon.
4. Paste your API Key in the **Settings** section and click **💾 Save Key**.
5. Enter your **Course Start Date** (the date you personally plan to begin the course) and click **💾 Save Date**. This date is used to auto-calculate due dates for each weekly Problem Set.

---

## Usage

1. Navigate to any MIT OCW course page (e.g., `https://ocw.mit.edu/courses/6-006-introduction-to-algorithms-spring-2020/`).
2. Click the extension icon and press **🔍 Deep Scan Course & Sync to Obsidian**.
3. Wait 10–30 seconds while the extension scans the Calendar, Lecture Notes, Assignments, and Readings pages.
4. Once complete, your Obsidian vault will have a new note under `MIT-OCW/<CourseCode>_<CourseTitle>_Summary.md`.
5. Use the **📋 Copy Lecture Links** button to copy all external resource URLs for NotebookLM.

---

## Due Date Auto-Calculation

MIT OpenCourseWare does not provide real deadlines since the materials are freely available outside of semester context. Instead, this extension calculates **recommended self-study due dates** based on the **Course Start Date** you configure.

| Rule                        | Calculation                                 |
| :-------------------------- | :------------------------------------------ |
| Problem Set N due date      | `Start Date + (N × 7)` days                 |
| Final Exam target date      | `Start Date + (total_weeks × 7)` days       |
| Quiz / Midterm target dates | Proportional to week number in the calendar |

**Example:** If your Start Date is `2026-03-01` and there are 14 weeks:

| Assignment    | Calculated Due Date |
| :------------ | :------------------ |
| Problem Set 0 | 2026-03-08          |
| Problem Set 1 | 2026-03-15          |
| Problem Set 2 | 2026-03-22          |
| ...           | ...                 |
| Final Exam    | 2026-06-07          |

---

## Generated Obsidian Note Structure

Each synced note is saved to:

```
<Your Vault>/MIT-OCW/<CourseCode>_<CourseTitle>_Summary.md
```

The note is structured as follows:

---

### Section Overview

| Section                                                              | Description                                                            |
| :------------------------------------------------------------------- | :--------------------------------------------------------------------- |
| [YAML Frontmatter](#-yaml-frontmatter)                               | Machine-readable metadata for the note                                 |
| [📅 Weekly Schedule](#-weekly-schedule)                               | Full weekly activity table with types, links, and calculated due dates |
| [📊 Weekly Key Points Summary](#-weekly-key-points-summary)           | Per-week roll-up of lectures, problem sets, and quizzes                |
| [📒 NotebookLM Source Links](#-notebooklm-source-links)               | Lecture and reading URLs ready to paste into NotebookLM                |
| [🎬 NotebookLM Video Script Prompt](#-notebooklm-video-script-prompt) | Auto-generated instructional design prompt per week                    |
| [📖 Material Details](#-material-details)                             | Full detail content for every scanned resource                         |

---

### 🔖 YAML Frontmatter

Added at the very top of the note. Obsidian reads these fields as note properties.

```yaml
---
course: "6.006 Introduction to Algorithms"
course_url: "https://ocw.mit.edu/courses/6-006-introduction-to-algorithms-spring-2020/"
instructors: "Prof. Erik Demaine, Dr. Jason Ku, Prof. Justin Solomon"
term: "Spring 2020"
level: "Undergraduate"
department: "Electrical Engineering and Computer Science"
start_date: "2026-03-01"
synced: "2026-02-26"
---
```

| Field         | Value                                                               |
| :------------ | :------------------------------------------------------------------ |
| `course`      | Course code + title extracted from the page `<h1>`                  |
| `course_url`  | The canonical OCW course URL                                        |
| `instructors` | Instructor names from the course info sidebar                       |
| `term`        | Semester and year (e.g., Spring 2020)                               |
| `level`       | Undergraduate / Graduate                                            |
| `department`  | MIT department name                                                 |
| `start_date`  | Your configured personal start date (used for due date calculation) |
| `synced`      | The date the scan was run (ISO format `YYYY-MM-DD`)                 |

---

### 📅 Weekly Schedule

A complete table of every weekly activity in the course, with calculated due dates for all Problem Sets, Quizzes, and Exams.

```markdown
## 📅 Weekly Schedule

| Week | Type        | Task                                                                                          | Calculated Due Date |
| :--- | :---------- | :-------------------------------------------------------------------------------------------- | :------------------ |
| 1    | Lecture     | [Lecture 1: Introduction (PDF)](https://ocw.mit.edu/courses/…/resources/mit6_006s20_lec1/)    | —                   |
| 1    | Lecture     | [Lecture 2: Data Structures (PDF)](https://ocw.mit.edu/courses/…/resources/mit6_006s20_lec2/) | —                   |
| 1    | Recitation  | [Recitation 1 Notes (PDF)](https://ocw.mit.edu/courses/…/resources/mit6_006s20_r01/)          | —                   |
| 1    | Problem Set | [Problem Set 0 (PDF)](https://ocw.mit.edu/courses/…/resources/mit6_006s20_ps0-questions/)     | 2026-03-08          |
| 2    | Lecture     | [Lecture 3: Sorting (PDF)](https://ocw.mit.edu/courses/…/resources/mit6_006s20_lec3/)         | —                   |
| 2    | Problem Set | [Problem Set 1 (PDF)](https://ocw.mit.edu/courses/…/resources/mit6_006s20_ps1-questions/)     | 2026-03-15          |
| 7    | Quiz        | Quiz 1                                                                                        | 2026-04-19          |
| 14   | Exam        | Final Exam                                                                                    | 2026-06-07          |
```

**Activity types:**

| Type          | Detected by                                                              |
| :------------ | :----------------------------------------------------------------------- |
| `Lecture`     | Links on `/pages/lecture-notes/` or `/resources/` matching `lec` pattern |
| `Recitation`  | Links on `/pages/lecture-notes/` matching `r0` / recitation pattern      |
| `Problem Set` | Links on `/pages/assignments/` matching `ps` prefix                      |
| `Quiz`        | Detected in Calendar text as "Quiz N"                                    |
| `Exam`        | Detected in Calendar text as "Final Exam" or "Midterm"                   |

---

### 📊 Weekly Key Points Summary

A compact per-week roll-up table for a quick overview of the entire course load.

```markdown
## 📊 Weekly Key Points Summary

| Week | Lecture Topics                          | Problem Set                | Quiz / Exam | Calculated Due Date |
| :--- | :-------------------------------------- | :------------------------- | :---------- | :------------------ |
| 1    | Introduction, Data Structures           | [Problem Set 0](https://…) | —           | 2026-03-08          |
| 2    | Sorting, Hashing                        | [Problem Set 1](https://…) | —           | 2026-03-15          |
| 3    | Linear Sorting                          | [Problem Set 2](https://…) | —           | 2026-03-22          |
| 4    | Binary Trees Part 1 & 2, AVL            | [Problem Set 3](https://…) | —           | 2026-03-29          |
| 5    | Binary Heaps, BFS                       | [Problem Set 4](https://…) | —           | 2026-04-05          |
| 6    | DFS, Weighted Shortest Paths            | —                          | —           | —                   |
| 7    | Bellman-Ford                            | [Problem Set 5](https://…) | Quiz 1      | 2026-04-19          |
| 8    | Dijkstra, Johnson's Algorithm           | [Problem Set 6](https://…) | —           | 2026-04-26          |
| 9    | Dynamic Programming, Part 1 & 2         | —                          | —           | —                   |
| 10   | Dynamic Programming, Part 3             | [Problem Set 7](https://…) | Quiz 2      | 2026-05-10          |
| 11   | Dynamic Programming, Part 4, Complexity | [Problem Set 8](https://…) | —           | 2026-05-17          |
| 12   | Course Review                           | —                          | Quiz 3      | 2026-05-24          |
| 13   | Algorithms—Next Steps                   | —                          | —           | —                   |
| 14   | —                                       | —                          | Final Exam  | 2026-06-07          |
```

- Lecture topics are listed as plain text (joined from that week's lectures).
- Problem Set column is a clickable Markdown link to the Questions PDF.
- `Calculated Due Date` applies only to Problem Sets, Quizzes, and Exams. Shows `—` for Lecture/Recitation weeks with no graded item.

---

### 📒 NotebookLM Source Links

A plain-text code block containing all **external** lecture note URLs (direct PDF links on `ocw.mit.edu`). These are publicly accessible without login.

```markdown
## 📒 NotebookLM Source Links

> **How to use:** Copy the URLs below → Go to [NotebookLM](https://notebooklm.google.com/) → Add Source → Website → paste each URL.
> *(Only publicly accessible OCW resource URLs are included.)*

​```
https://ocw.mit.edu/courses/6-006-introduction-to-algorithms-spring-2020/resources/mit6_006s20_lec1/
https://ocw.mit.edu/courses/6-006-introduction-to-algorithms-spring-2020/resources/mit6_006s20_lec2/
https://ocw.mit.edu/courses/6-006-introduction-to-algorithms-spring-2020/resources/mit6_006s20_lec3/
…
​```
```

> **Tip:** You can also click **📋 Copy Lecture Links** in the extension popup to copy this list directly to your clipboard.

---

### 🎬 NotebookLM Video Script Prompt

An auto-generated instructional design prompt block **for every week in the course**. Paste this into a NotebookLM notebook (after adding the lecture note sources) to generate an 8–12 minute educational video script.

````markdown
## 🎬 NotebookLM Video Script Prompt

> **How to use:** Add the Lecture Note sources (above) to your NotebookLM notebook, then paste this prompt into the chat to generate a teaching video script.

​```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
📌 PROMPT FOR: Week 1
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Role: Professional Instructional Designer & Senior Teaching Assistant.

Task: Generate an 8–12 minute Educational Video Overview based on the
"6.006 Introduction to Algorithms" curriculum.

───────────────────────────────────────
Instructions for the Video Engine:
───────────────────────────────────────

Scope: Focus exclusively on the content for [Week 1].

Narration Style: Use clear, academic, yet engaging English. Avoid overly
robotic phrasing. Use phrases like "Let's dive into...", "Consider this
analogy...", and "The takeaway here is...".

Structure & Visual Emphasis:

  🎬 Introduction (1 min):
     Start with a high-level real-world problem that motivates this week's content.
     Introduce the Weekly Topics and Learning Outcomes listed below.

  📚 Deep Dive (5–6 mins):
     For each topic ($Introduction to Algorithms$, $Data Structures$), explain:
       1. The Mechanism — what it is and how it works
       2. The Impact — why it matters for system/real-world performance
     Use the provided lecture notes to reference specific details, pseudocode, or proofs.

  💬 Critical Thinking Section (2–3 mins):
     Pose a problem-solving challenge relevant to this week's topics.
     Instead of giving direct answers, provide a Decision Matrix:
       "When choosing between approaches, consider these 3 factors..."
     Help students build their own reasoning framework.

  📝 Problem Set Guidance (1–2 mins):
     Explicitly mention the Problem Set listed below.
     Walk through the type of problems expected and highlight common student errors.

  🎯 Wrap-up (1 min):
     Synthesize the key concepts into a "Big Picture" summary.
     Remind students what skills they have now developed.

Technical Constraints:
  - Ground every explanation in the uploaded lecture notes in this notebook.
  - If notes discuss specific algorithms or pseudocode, ensure the video highlights those details.
  - Maintain pacing that allows complex concepts to be absorbed — do not rush critical sections.
  - Use $technical terms$ in the video script wherever you reference core concepts.

───────────────────────────────────────
Input Data for this Video:
───────────────────────────────────────

Week: 1
Calculated Study Period: 2026-03-01 → 2026-03-08

Lecture Topics:
  - $Introduction to Algorithms$
  - $Data Structures (Dynamic Arrays, Sequences)$

Lecture Notes:
  - Lecture 1: Introduction (PDF)
  - Lecture 2: Data Structures (PDF)

Recitation Notes:
  - Recitation 1 Notes (PDF)
  - Recitation 2 Notes (PDF)

Problem Set:
  - Problem Set 0 (Due: 2026-03-08)

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
📌 PROMPT FOR: Week 2
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
… (repeats for every week)
​```
````

**How the prompt is populated:**

| Prompt Field            | Source                                                                          |
| :---------------------- | :------------------------------------------------------------------------------ |
| Week                    | Week number from the Calendar page                                              |
| Calculated Study Period | `Start Date + (N-1)×7 days` → `Start Date + N×7 days`                           |
| Lecture Topics          | Lecture titles from that week in the Calendar (e.g., "Lecture 1: Introduction") |
| Lecture Notes           | Linked PDFs on the Lecture Notes page for that week                             |
| Recitation Notes        | Linked Recitation PDFs on the Lecture Notes page for that week                  |
| Problem Set             | Problem Set for that week (from Assignment page), with calculated due date      |

---

### 📖 Material Details

A full per-resource breakdown appended after all summary sections.

**For Lecture Notes:**

```markdown
## 📖 Material Details

### Week 1 — Lecture 1: Introduction

- **Type**: Lecture
- **Week**: 1
- **PDF**: [Lecture 1 Notes (PDF)](https://ocw.mit.edu/courses/…/resources/mit6_006s20_lec1/)

---

### Week 1 — Recitation 1

- **Type**: Recitation
- **Week**: 1
- **PDF**: [Recitation 1 Notes (PDF)](https://ocw.mit.edu/courses/…/resources/mit6_006s20_r01/)

---
```

**For Problem Sets:**

```markdown
### Week 1 — Problem Set 0

- **Type**: Problem Set
- **Week**: 1
- **Calculated Due Date**: 2026-03-08
- **Questions PDF**: [Problem Set 0 Questions (PDF)](https://ocw.mit.edu/courses/…/resources/mit6_006s20_ps0-questions/)
- **Template ZIP**: [Problem Set 0 Template (ZIP)](https://ocw.mit.edu/courses/…/resources/mit6_006s20_ps0-template/)
- **Solutions PDF**: [Problem Set 0 Solutions (PDF)](https://ocw.mit.edu/courses/…/resources/mit6_006s20_ps0-solutions/)

---
```

**For Quizzes / Exams:**

```markdown
### Week 7 — Quiz 1

- **Type**: Quiz
- **Week**: 7
- **Calculated Due Date**: 2026-04-19

---

### Week 14 — Final Exam

- **Type**: Exam
- **Week**: 14
- **Calculated Due Date**: 2026-06-07

---
```

---

## How Due Dates Are Calculated

The extension applies the following algorithm when building the note:

```
start_date = user-configured date (stored in chrome.storage.local)

for each week N in the calendar:
    week_due_date = start_date + (N × 7) days

    for each item in week N:
        if item.type is Problem Set, Quiz, or Exam:
            item.due_date = week_due_date
        else:
            item.due_date = "—"   // Lectures and Recitations have no due date
```

- If no start date is configured, the extension shows `(No start date set)` instead of a date.
- The start date can be updated at any time in the extension settings; re-running the scan will regenerate the note with recalculated dates.

---

## Permissions

| Permission                      | Reason                                            |
| :------------------------------ | :------------------------------------------------ |
| `activeTab`                     | Read the currently active OCW course tab          |
| `scripting`                     | Inject content scripts to scan page content       |
| `storage`                       | Save your Obsidian API key and start date locally |
| `tabs`                          | Query the active tab URL                          |
| `clipboardWrite`                | Copy lecture links to clipboard                   |
| `host_permissions: ocw.mit.edu` | Access course content on MIT OCW domain           |

---

## Privacy

- No data is transmitted to any third-party server.
- All processing is done locally in your browser.
- Your Obsidian API key and start date are stored locally using `chrome.storage.local`.
- The extension only communicates with `ocw.mit.edu` (to fetch course content) and your local Obsidian instance (`127.0.0.1:27124`).

---

## License

MIT License — see [LICENSE](LICENSE) for details.
