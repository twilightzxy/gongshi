# Work Hours Calculator Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a phone-first static web app that records weekday punch times, calculates effective weekly work hours, and can be deployed to GitHub Pages.

**Architecture:** Use plain static files with an ES module JavaScript entry point. Keep work-time calculations as pure exported functions so Node tests can import them directly, while browser-only code initializes the UI only when `document` exists. Store entries in `localStorage`, with JSON export/import for backup.

**Tech Stack:** HTML, CSS, vanilla JavaScript ES modules, Node.js built-in test runner.

## Global Constraints

- Only Monday through Friday count toward the weekly total.
- Each day has one arrival punch and one departure punch.
- Effective start time is the later of the recorded arrival time and 08:00.
- Lunch 12:00-13:30 does not count as work time.
- Dinner/rest 17:30-18:30 does not count as work time.
- Break deduction is based only on overlap with the effective work interval.
- Weekly target is 40 hours.
- Data is stored in browser `localStorage`.
- Exported backup is JSON with a schema version.
- Import fully validates before writing anything, then merges valid imported entries with same-date overwrite.
- Invalid imports must not overwrite existing data or partially import records.
- First version has no backend, login, cloud database, weekend tracking, or automatic multi-device sync.
- The page must be usable on a phone-width viewport.

---

## File Structure

- Create `package.json`: marks the project as an ES module package and provides `npm test`.
- Create `index.html`: app shell, weekday form container, backup controls, and status region.
- Create `styles.css`: phone-first styling.
- Create `app.js`: pure calculation helpers, storage helpers, backup helpers, DOM rendering, and event handling.
- Create `tests/app.test.mjs`: Node tests for calculation and backup validation behavior.
- Create `README.md`: local use, GitHub Pages deployment, and storage limitations.

---

### Task 1: Calculation Core

**Files:**
- Create: `package.json`
- Create: `app.js`
- Create: `tests/app.test.mjs`

**Interfaces:**
- Produces: `timeToMinutes(time: string): number | null`
- Produces: `minutesToTime(minutes: number): string`
- Produces: `formatMinutes(minutes: number): string`
- Produces: `subtractOverlap(start: number, end: number, breakStart: number, breakEnd: number): number`
- Produces: `calculateWorkedMinutes(arrival: string, departure: string): { status: "complete", minutes: number } | { status: "incomplete", minutes: 0 } | { status: "invalid", minutes: 0 }`

- [ ] **Step 1: Create the Node test package**

Create `package.json`:

```json
{
  "name": "work-hours-calculator",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "test": "node --test"
  }
}
```

- [ ] **Step 2: Write failing calculation tests**

Create `tests/app.test.mjs`:

```javascript
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  calculateWorkedMinutes,
  formatMinutes,
  subtractOverlap,
  timeToMinutes,
} from '../app.js';

test('timeToMinutes parses HH:MM values', () => {
  assert.equal(timeToMinutes('08:03'), 483);
  assert.equal(timeToMinutes('23:59'), 1439);
  assert.equal(timeToMinutes('24:00'), null);
  assert.equal(timeToMinutes('abc'), null);
});

test('formatMinutes formats hours and padded minutes', () => {
  assert.equal(formatMinutes(0), '0:00');
  assert.equal(formatMinutes(45), '0:45');
  assert.equal(formatMinutes(480), '8:00');
  assert.equal(formatMinutes(2385), '39:45');
});

test('subtractOverlap subtracts only break overlap', () => {
  assert.equal(subtractOverlap(8 * 60, 12 * 60, 12 * 60, 13 * 60 + 30), 240);
  assert.equal(subtractOverlap(8 * 60, 12 * 60 + 30, 12 * 60, 13 * 60 + 30), 240);
  assert.equal(subtractOverlap(8 * 60, 14 * 60, 12 * 60, 13 * 60 + 30), 270);
  assert.equal(subtractOverlap(18 * 60, 19 * 60, 17 * 60 + 30, 18 * 60 + 30), 30);
});

test('early arrival starts at 08:00 and deducts lunch', () => {
  assert.deepEqual(calculateWorkedMinutes('07:45', '17:30'), {
    status: 'complete',
    minutes: 480,
  });
});

test('full dinner/rest interval is deducted', () => {
  assert.deepEqual(calculateWorkedMinutes('08:00', '18:30'), {
    status: 'complete',
    minutes: 480,
  });
});

test('partial dinner/rest interval is deducted', () => {
  assert.deepEqual(calculateWorkedMinutes('08:00', '18:00'), {
    status: 'complete',
    minutes: 450,
  });
});

test('times before lunch do not deduct lunch', () => {
  assert.deepEqual(calculateWorkedMinutes('08:00', '11:30'), {
    status: 'complete',
    minutes: 210,
  });
});

test('missing arrival or departure is incomplete', () => {
  assert.deepEqual(calculateWorkedMinutes('', '18:00'), {
    status: 'incomplete',
    minutes: 0,
  });
  assert.deepEqual(calculateWorkedMinutes('08:00', ''), {
    status: 'incomplete',
    minutes: 0,
  });
});

test('departure earlier than arrival is invalid', () => {
  assert.deepEqual(calculateWorkedMinutes('18:00', '08:00'), {
    status: 'invalid',
    minutes: 0,
  });
});
```

- [ ] **Step 3: Run tests and confirm failure**

Run: `npm test`

Expected: FAIL because `app.js` does not exist or does not export the required functions.

- [ ] **Step 4: Implement calculation helpers**

Create `app.js` with the calculation section first:

```javascript
const START_OF_DAY = 8 * 60;
const LUNCH_START = 12 * 60;
const LUNCH_END = 13 * 60 + 30;
const DINNER_START = 17 * 60 + 30;
const DINNER_END = 18 * 60 + 30;

export function timeToMinutes(time) {
  if (typeof time !== 'string' || !/^\d{2}:\d{2}$/.test(time)) {
    return null;
  }

  const [hoursText, minutesText] = time.split(':');
  const hours = Number(hoursText);
  const minutes = Number(minutesText);

  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    return null;
  }

  return hours * 60 + minutes;
}

export function minutesToTime(minutes) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}

export function formatMinutes(minutes) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return `${hours}:${String(rest).padStart(2, '0')}`;
}

export function subtractOverlap(start, end, breakStart, breakEnd) {
  const overlapStart = Math.max(start, breakStart);
  const overlapEnd = Math.min(end, breakEnd);
  const overlap = Math.max(0, overlapEnd - overlapStart);
  return end - start - overlap;
}

export function calculateWorkedMinutes(arrival, departure) {
  if (!arrival || !departure) {
    return { status: 'incomplete', minutes: 0 };
  }

  const arrivalMinutes = timeToMinutes(arrival);
  const departureMinutes = timeToMinutes(departure);

  if (arrivalMinutes === null || departureMinutes === null) {
    return { status: 'invalid', minutes: 0 };
  }

  if (departureMinutes < arrivalMinutes) {
    return { status: 'invalid', minutes: 0 };
  }

  let start = Math.max(arrivalMinutes, START_OF_DAY);
  const end = departureMinutes;

  if (end <= start) {
    return { status: 'complete', minutes: 0 };
  }

  const lunchOverlap = Math.max(0, Math.min(end, LUNCH_END) - Math.max(start, LUNCH_START));
  const dinnerOverlap = Math.max(0, Math.min(end, DINNER_END) - Math.max(start, DINNER_START));
  const minutes = end - start - lunchOverlap - dinnerOverlap;

  return { status: 'complete', minutes: Math.max(0, minutes) };
}
```

- [ ] **Step 5: Run tests**

Run: `npm test`

Expected: PASS.

- [ ] **Step 6: Commit**

Run:

```bash
git add package.json app.js tests/app.test.mjs
git commit -m "feat: add work hours calculation core"
```

---

### Task 2: Week Model and Backup Validation

**Files:**
- Modify: `app.js`
- Modify: `tests/app.test.mjs`

**Interfaces:**
- Consumes: calculation helpers from Task 1.
- Produces: `toDateKey(date: Date): string`
- Produces: `getWeekDays(date: Date): Array<{ key: string, label: string, weekday: string }>`
- Produces: `createBackupPayload(entries: Record<string, { arrival?: string, departure?: string }>): { schemaVersion: 1, exportedAt: string, entries: Record<string, { arrival: string, departure: string }> }`
- Produces: `parseBackupPayload(payload: unknown): { ok: true, entries: Record<string, { arrival: string, departure: string }> } | { ok: false, error: string }`
- Produces: `mergeEntries(currentEntries, importedEntries): Record<string, { arrival: string, departure: string }>`

- [ ] **Step 1: Add failing week and backup tests**

Append to `tests/app.test.mjs`:

```javascript
import {
  createBackupPayload,
  getWeekDays,
  mergeEntries,
  parseBackupPayload,
  toDateKey,
} from '../app.js';

test('toDateKey formats local dates as YYYY-MM-DD', () => {
  assert.equal(toDateKey(new Date(2026, 5, 22)), '2026-06-22');
});

test('getWeekDays returns Monday through Friday for selected week', () => {
  assert.deepEqual(
    getWeekDays(new Date(2026, 5, 25)).map((day) => day.key),
    ['2026-06-22', '2026-06-23', '2026-06-24', '2026-06-25', '2026-06-26'],
  );
});

test('createBackupPayload includes schema version and normalized entries', () => {
  const backup = createBackupPayload({
    '2026-06-22': { arrival: '08:03', departure: '18:45' },
    '2026-06-23': { arrival: '', departure: '18:45' },
  });

  assert.equal(backup.schemaVersion, 1);
  assert.equal(typeof backup.exportedAt, 'string');
  assert.deepEqual(backup.entries, {
    '2026-06-22': { arrival: '08:03', departure: '18:45' },
    '2026-06-23': { arrival: '', departure: '18:45' },
  });
});

test('parseBackupPayload accepts valid backups', () => {
  assert.deepEqual(parseBackupPayload({
    schemaVersion: 1,
    exportedAt: '2026-06-25T00:00:00.000Z',
    entries: {
      '2026-06-22': { arrival: '08:00', departure: '18:30' },
    },
  }), {
    ok: true,
    entries: {
      '2026-06-22': { arrival: '08:00', departure: '18:30' },
    },
  });
});

test('parseBackupPayload rejects invalid backups without partial entries', () => {
  assert.deepEqual(parseBackupPayload({
    schemaVersion: 1,
    entries: {
      '2026-06-22': { arrival: '08:00', departure: '18:30' },
      'bad-date': { arrival: '08:00', departure: '18:30' },
    },
  }), {
    ok: false,
    error: 'Backup contains an invalid date key.',
  });
});

test('mergeEntries overwrites same date and preserves other dates', () => {
  assert.deepEqual(
    mergeEntries(
      { '2026-06-22': { arrival: '08:00', departure: '18:00' } },
      { '2026-06-22': { arrival: '08:10', departure: '18:30' }, '2026-06-23': { arrival: '08:00', departure: '' } },
    ),
    {
      '2026-06-22': { arrival: '08:10', departure: '18:30' },
      '2026-06-23': { arrival: '08:00', departure: '' },
    },
  );
});
```

- [ ] **Step 2: Run tests and confirm failure**

Run: `npm test`

Expected: FAIL because the new exports do not exist.

- [ ] **Step 3: Implement week and backup helpers**

Append these exports to `app.js`:

```javascript
const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const WEEKDAY_LABELS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export function toDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getWeekDays(date) {
  const selected = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = selected.getDay();
  const daysSinceMonday = day === 0 ? 6 : day - 1;
  const monday = new Date(selected);
  monday.setDate(selected.getDate() - daysSinceMonday);

  return Array.from({ length: 5 }, (_, index) => {
    const current = new Date(monday);
    current.setDate(monday.getDate() + index);
    return {
      key: toDateKey(current),
      label: `${current.getMonth() + 1}/${current.getDate()}`,
      weekday: WEEKDAY_LABELS[current.getDay()],
    };
  });
}

function normalizeEntry(entry) {
  return {
    arrival: typeof entry?.arrival === 'string' ? entry.arrival : '',
    departure: typeof entry?.departure === 'string' ? entry.departure : '',
  };
}

export function createBackupPayload(entries) {
  const normalizedEntries = {};

  for (const [key, entry] of Object.entries(entries)) {
    normalizedEntries[key] = normalizeEntry(entry);
  }

  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    entries: normalizedEntries,
  };
}

export function parseBackupPayload(payload) {
  if (!payload || typeof payload !== 'object') {
    return { ok: false, error: 'Backup file is not valid JSON data.' };
  }

  if (payload.schemaVersion !== 1) {
    return { ok: false, error: 'Backup schema version is not supported.' };
  }

  if (!payload.entries || typeof payload.entries !== 'object' || Array.isArray(payload.entries)) {
    return { ok: false, error: 'Backup entries are missing or invalid.' };
  }

  const parsed = {};

  for (const [key, entry] of Object.entries(payload.entries)) {
    if (!DATE_KEY_PATTERN.test(key)) {
      return { ok: false, error: 'Backup contains an invalid date key.' };
    }

    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      return { ok: false, error: 'Backup contains an invalid entry.' };
    }

    const normalized = normalizeEntry(entry);

    if (
      (normalized.arrival && timeToMinutes(normalized.arrival) === null) ||
      (normalized.departure && timeToMinutes(normalized.departure) === null)
    ) {
      return { ok: false, error: 'Backup contains an invalid time value.' };
    }

    parsed[key] = normalized;
  }

  return { ok: true, entries: parsed };
}

export function mergeEntries(currentEntries, importedEntries) {
  return {
    ...currentEntries,
    ...importedEntries,
  };
}
```

- [ ] **Step 4: Run tests**

Run: `npm test`

Expected: PASS.

- [ ] **Step 5: Commit**

Run:

```bash
git add app.js tests/app.test.mjs
git commit -m "feat: add week and backup helpers"
```

---

### Task 3: Static UI and Rendering

**Files:**
- Create: `index.html`
- Create: `styles.css`
- Modify: `app.js`

**Interfaces:**
- Consumes: `getWeekDays`, `calculateWorkedMinutes`, `formatMinutes`, `toDateKey`.
- Produces: browser UI that renders week navigation, five weekday rows, daily totals, weekly total, and status messages.

- [ ] **Step 1: Create the HTML shell**

Create `index.html`:

```html
<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>工时计算器</title>
    <link rel="stylesheet" href="./styles.css">
  </head>
  <body>
    <main class="app">
      <header class="app-header">
        <h1>工时计算器</h1>
        <div class="week-controls" aria-label="周切换">
          <button type="button" data-action="previous-week">上一周</button>
          <button type="button" data-action="current-week">本周</button>
          <button type="button" data-action="next-week">下一周</button>
        </div>
        <p class="week-range" data-week-range></p>
      </header>

      <section class="summary" aria-label="本周汇总">
        <div>
          <span>本周有效工时</span>
          <strong data-week-total>0:00</strong>
        </div>
        <div>
          <span>目标</span>
          <strong>40:00</strong>
        </div>
        <div>
          <span>进度</span>
          <strong data-week-delta>还差 40:00</strong>
        </div>
      </section>

      <section class="entries" data-entry-list aria-label="工作日打卡"></section>

      <section class="tools" aria-label="工具">
        <button type="button" data-action="clear-week">清空本周</button>
        <button type="button" data-action="export-backup">导出备份</button>
        <label class="import-button">
          导入备份
          <input type="file" accept="application/json,.json" data-import-file>
        </label>
      </section>

      <p class="status" data-status role="status"></p>
    </main>

    <script type="module" src="./app.js"></script>
  </body>
</html>
```

- [ ] **Step 2: Add phone-first styles**

Create `styles.css`:

```css
:root {
  color-scheme: light;
  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  background: #f5f7fb;
  color: #172033;
}

* {
  box-sizing: border-box;
}

body {
  margin: 0;
  background: #f5f7fb;
}

button,
input {
  font: inherit;
}

button,
.import-button {
  border: 1px solid #c9d3e5;
  border-radius: 8px;
  background: #ffffff;
  color: #172033;
  padding: 0.7rem 0.8rem;
  cursor: pointer;
}

button:active,
.import-button:active {
  transform: translateY(1px);
}

.app {
  width: min(100%, 760px);
  margin: 0 auto;
  padding: 1rem;
}

.app-header {
  display: grid;
  gap: 0.75rem;
}

.app-header h1 {
  margin: 0;
  font-size: 1.5rem;
}

.week-controls,
.tools {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.5rem;
}

.week-range,
.status {
  min-height: 1.4rem;
  margin: 0;
  color: #4a5a73;
}

.summary {
  display: grid;
  grid-template-columns: 1fr;
  gap: 0.5rem;
  margin: 1rem 0;
}

.summary div,
.entry {
  border: 1px solid #d9e1ef;
  border-radius: 8px;
  background: #ffffff;
  padding: 0.9rem;
}

.summary span,
.entry-date,
.entry-status {
  display: block;
  color: #63708a;
  font-size: 0.9rem;
}

.summary strong {
  display: block;
  margin-top: 0.2rem;
  font-size: 1.4rem;
}

.entries {
  display: grid;
  gap: 0.75rem;
}

.entry {
  display: grid;
  gap: 0.75rem;
}

.entry-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.75rem;
}

.entry-title {
  font-weight: 700;
}

.entry-fields {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.5rem;
}

.field {
  display: grid;
  gap: 0.35rem;
}

.field label {
  color: #4a5a73;
  font-size: 0.9rem;
}

.field input {
  width: 100%;
  border: 1px solid #c9d3e5;
  border-radius: 8px;
  padding: 0.65rem;
}

.entry-actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.5rem;
}

.entry-result {
  display: flex;
  justify-content: space-between;
  gap: 0.75rem;
  font-weight: 700;
}

.entry.invalid {
  border-color: #e28a8a;
}

.entry.invalid .entry-status {
  color: #a63f3f;
}

.tools {
  margin: 1rem 0 0.75rem;
}

.import-button {
  text-align: center;
}

.import-button input {
  display: none;
}

@media (min-width: 640px) {
  .summary {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .entry {
    grid-template-columns: 1.2fr 1.6fr 1.2fr 1fr;
    align-items: center;
  }

  .entry-actions {
    grid-template-columns: 1fr;
  }
}
```

- [ ] **Step 3: Add DOM state and rendering**

Append to `app.js`:

```javascript
const WEEK_TARGET_MINUTES = 40 * 60;

let selectedDate = new Date();
let entries = {};

function getEntry(key) {
  return entries[key] || { arrival: '', departure: '' };
}

function setStatus(message) {
  const status = document.querySelector('[data-status]');
  status.textContent = message;
}

function render() {
  const weekDays = getWeekDays(selectedDate);
  const list = document.querySelector('[data-entry-list]');
  const range = document.querySelector('[data-week-range]');
  const weekTotal = document.querySelector('[data-week-total]');
  const weekDelta = document.querySelector('[data-week-delta]');

  range.textContent = `${weekDays[0].key} 至 ${weekDays[4].key}`;
  list.innerHTML = '';

  let total = 0;

  for (const day of weekDays) {
    const entry = getEntry(day.key);
    const result = calculateWorkedMinutes(entry.arrival, entry.departure);
    total += result.minutes;

    const row = document.createElement('article');
    row.className = `entry ${result.status === 'invalid' ? 'invalid' : ''}`;
    row.dataset.date = day.key;
    row.innerHTML = `
      <div class="entry-head">
        <div>
          <span class="entry-title">${day.weekday}</span>
          <span class="entry-date">${day.key}</span>
        </div>
      </div>
      <div class="entry-fields">
        <div class="field">
          <label for="arrival-${day.key}">到达</label>
          <input id="arrival-${day.key}" type="time" value="${entry.arrival}" data-field="arrival">
        </div>
        <div class="field">
          <label for="departure-${day.key}">离开</label>
          <input id="departure-${day.key}" type="time" value="${entry.departure}" data-field="departure">
        </div>
      </div>
      <div class="entry-actions">
        <button type="button" data-punch="arrival">现在到达</button>
        <button type="button" data-punch="departure">现在离开</button>
      </div>
      <div class="entry-result">
        <span>${formatResultLabel(result)}</span>
        <span>${formatMinutes(result.minutes)}</span>
      </div>
    `;
    list.append(row);
  }

  weekTotal.textContent = formatMinutes(total);
  const delta = WEEK_TARGET_MINUTES - total;
  weekDelta.textContent = delta > 0 ? `还差 ${formatMinutes(delta)}` : `已超 ${formatMinutes(Math.abs(delta))}`;
}

function formatResultLabel(result) {
  if (result.status === 'incomplete') {
    return '未完成';
  }
  if (result.status === 'invalid') {
    return '时间无效';
  }
  return '有效工时';
}
```

- [ ] **Step 4: Add browser initialization guard**

Append to `app.js`:

```javascript
function initApp() {
  render();
}

if (typeof document !== 'undefined') {
  initApp();
}
```

- [ ] **Step 5: Verify tests still pass**

Run: `npm test`

Expected: PASS.

- [ ] **Step 6: Open local page**

Run: `Start-Process .\index.html`

Expected: Browser opens the calculator, shows current Monday-Friday range, five rows, and a 0:00 weekly total.

- [ ] **Step 7: Commit**

Run:

```bash
git add index.html styles.css app.js
git commit -m "feat: render work hours calculator UI"
```

---

### Task 4: Local Persistence and Punch Actions

**Files:**
- Modify: `app.js`
- Modify: `tests/app.test.mjs`

**Interfaces:**
- Consumes: UI from Task 3.
- Produces: `loadEntries(storage?: Storage): Record<string, { arrival: string, departure: string }>`
- Produces: `saveEntries(nextEntries, storage?: Storage): { ok: true } | { ok: false, error: string }`
- Produces: working manual edits, current-time punch buttons, week navigation, and clear-current-week.

- [ ] **Step 1: Add storage helper tests**

Append to `tests/app.test.mjs`:

```javascript
import {
  loadEntries,
  saveEntries,
} from '../app.js';

function createMemoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem(key) {
      return data.has(key) ? data.get(key) : null;
    },
    setItem(key, value) {
      data.set(key, String(value));
    },
    removeItem(key) {
      data.delete(key);
    },
  };
}

test('loadEntries returns stored entries', () => {
  const storage = createMemoryStorage({
    workHoursEntries: JSON.stringify({
      '2026-06-22': { arrival: '08:00', departure: '18:30' },
    }),
  });

  assert.deepEqual(loadEntries(storage), {
    '2026-06-22': { arrival: '08:00', departure: '18:30' },
  });
});

test('loadEntries returns empty object for corrupt storage', () => {
  const storage = createMemoryStorage({ workHoursEntries: '{bad' });
  assert.deepEqual(loadEntries(storage), {});
});

test('saveEntries writes JSON and reports success', () => {
  const storage = createMemoryStorage();
  assert.deepEqual(saveEntries({ '2026-06-22': { arrival: '08:00', departure: '' } }, storage), { ok: true });
  assert.deepEqual(JSON.parse(storage.getItem('workHoursEntries')), {
    '2026-06-22': { arrival: '08:00', departure: '' },
  });
});
```

- [ ] **Step 2: Run tests and confirm failure**

Run: `npm test`

Expected: FAIL because `loadEntries` and `saveEntries` do not exist.

- [ ] **Step 3: Implement storage helpers**

Append to `app.js` before DOM functions:

```javascript
const STORAGE_KEY = 'workHoursEntries';

export function loadEntries(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    if (!raw) {
      return {};
    }

    const parsed = JSON.parse(raw);
    const result = parseBackupPayload({ schemaVersion: 1, entries: parsed });
    return result.ok ? result.entries : {};
  } catch {
    return {};
  }
}

export function saveEntries(nextEntries, storage = globalThis.localStorage) {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(nextEntries));
    return { ok: true };
  } catch {
    return { ok: false, error: '无法保存到浏览器本地存储。' };
  }
}
```

- [ ] **Step 4: Wire storage into initialization**

Modify the top-level browser state section in `app.js`:

```javascript
let selectedDate = new Date();
let entries = {};
let canPersist = true;
```

Modify `initApp()`:

```javascript
function initApp() {
  entries = loadEntries();
  const saveResult = saveEntries(entries);
  canPersist = saveResult.ok;
  bindEvents();
  render();

  if (!canPersist) {
    setStatus('当前浏览器不支持本地保存，本次打开期间仍可计算。');
  }
}
```

- [ ] **Step 5: Add event handlers**

Append to `app.js` before `initApp()`:

```javascript
function persistAndRender(message = '') {
  const saveResult = saveEntries(entries);
  canPersist = saveResult.ok;
  render();
  setStatus(saveResult.ok ? message : saveResult.error);
}

function updateEntry(dateKey, field, value) {
  entries = {
    ...entries,
    [dateKey]: {
      ...getEntry(dateKey),
      [field]: value,
    },
  };
  persistAndRender();
}

function currentTimeValue() {
  const now = new Date();
  return minutesToTime(now.getHours() * 60 + now.getMinutes());
}

function clearCurrentWeek() {
  const nextEntries = { ...entries };
  for (const day of getWeekDays(selectedDate)) {
    delete nextEntries[day.key];
  }
  entries = nextEntries;
  persistAndRender('已清空本周。');
}

function bindEvents() {
  document.addEventListener('input', (event) => {
    const input = event.target.closest('[data-field]');
    if (!input) {
      return;
    }

    const row = input.closest('[data-date]');
    updateEntry(row.dataset.date, input.dataset.field, input.value);
  });

  document.addEventListener('click', (event) => {
    const punchButton = event.target.closest('[data-punch]');
    if (punchButton) {
      const row = punchButton.closest('[data-date]');
      updateEntry(row.dataset.date, punchButton.dataset.punch, currentTimeValue());
      return;
    }

    const actionButton = event.target.closest('[data-action]');
    if (!actionButton) {
      return;
    }

    if (actionButton.dataset.action === 'previous-week') {
      selectedDate.setDate(selectedDate.getDate() - 7);
      render();
    }

    if (actionButton.dataset.action === 'current-week') {
      selectedDate = new Date();
      render();
    }

    if (actionButton.dataset.action === 'next-week') {
      selectedDate.setDate(selectedDate.getDate() + 7);
      render();
    }

    if (actionButton.dataset.action === 'clear-week') {
      clearCurrentWeek();
    }
  });
}
```

- [ ] **Step 6: Run tests**

Run: `npm test`

Expected: PASS.

- [ ] **Step 7: Manual browser check**

Run: `Start-Process .\index.html`

Expected:

- Editing a time updates the row total.
- Refreshing the page keeps edited values.
- Clicking Now Arrival or Now Departure fills the current local time.
- Previous Week and Next Week show separate week entries.
- Clear Current Week removes only the selected week.

- [ ] **Step 8: Commit**

Run:

```bash
git add app.js tests/app.test.mjs
git commit -m "feat: persist punches and handle week actions"
```

---

### Task 5: Backup Import and Export UI

**Files:**
- Modify: `app.js`

**Interfaces:**
- Consumes: `createBackupPayload`, `parseBackupPayload`, `mergeEntries`, storage helpers, UI controls from Task 3.
- Produces: working Export Backup and Import Backup controls.

- [ ] **Step 1: Add export function**

Append to `app.js` before `bindEvents()`:

```javascript
function exportBackup() {
  const payload = createBackupPayload(entries);
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `work-hours-backup-${toDateKey(new Date())}.json`;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
  setStatus('备份已导出。');
}
```

- [ ] **Step 2: Add import function**

Append to `app.js` before `bindEvents()`:

```javascript
async function importBackup(file) {
  if (!file) {
    return;
  }

  try {
    const text = await file.text();
    const payload = JSON.parse(text);
    const parsed = parseBackupPayload(payload);

    if (!parsed.ok) {
      setStatus(parsed.error);
      return;
    }

    entries = mergeEntries(entries, parsed.entries);
    persistAndRender('备份已导入。');
  } catch {
    setStatus('无法读取备份文件。');
  }
}
```

- [ ] **Step 3: Wire backup controls into event handlers**

In the action button branch inside `bindEvents()`, add:

```javascript
if (actionButton.dataset.action === 'export-backup') {
  exportBackup();
}
```

Append to `bindEvents()`:

```javascript
document.querySelector('[data-import-file]').addEventListener('change', (event) => {
  importBackup(event.target.files[0]);
  event.target.value = '';
});
```

- [ ] **Step 4: Run tests**

Run: `npm test`

Expected: PASS.

- [ ] **Step 5: Manual browser check**

Run: `Start-Process .\index.html`

Expected:

- Export downloads a JSON file with `schemaVersion`, `exportedAt`, and `entries`.
- Importing that file restores entries.
- Importing a malformed JSON file shows an error and keeps current entries unchanged.

- [ ] **Step 6: Commit**

Run:

```bash
git add app.js
git commit -m "feat: add backup import and export"
```

---

### Task 6: Documentation and Final Verification

**Files:**
- Create: `README.md`
- Modify: files only if verification exposes defects.

**Interfaces:**
- Consumes: completed static app.
- Produces: user-facing instructions for local use, GitHub Pages deployment, storage limitations, and verification evidence.

- [ ] **Step 1: Create README**

Create `README.md`:

```markdown
# 工时计算器

一个个人使用的静态网页工时计算器，用于记录周一到周五的到达和离开时间，并统计本周有效工时是否达到 40 小时。

## 工时规则

- 只统计周一到周五。
- 早于 08:00 到达时，从 08:00 开始计工时。
- 午休 12:00-13:30 不计入工时。
- 晚餐/休息 17:30-18:30 不计入工时。
- 休息时间只扣除与实际工作区间重叠的部分。
- 本周目标为 40:00。

## 本地使用

直接打开 `index.html` 即可使用。

## 数据保存

打卡数据保存在当前浏览器的 `localStorage` 中。GitHub Pages 只负责托管网页，不保存你的打卡数据。

这意味着：

- 同一台手机、同一个浏览器再次打开时，数据会保留。
- 换手机或换浏览器不会自动同步。
- 清理浏览器数据可能删除打卡记录。
- 可以用“导出备份”和“导入备份”迁移或备份数据。

## 部署到 GitHub Pages

1. 把仓库推送到 GitHub。
2. 打开仓库 Settings。
3. 进入 Pages。
4. Source 选择 Deploy from a branch。
5. Branch 选择 `master` 或 `main`，目录选择 `/root`。
6. 保存后等待 GitHub 生成访问地址。

## 开发验证

运行自动测试：

```bash
npm test
```
```

- [ ] **Step 2: Run automated tests**

Run: `npm test`

Expected: PASS.

- [ ] **Step 3: Inspect repository status**

Run: `git status --short`

Expected: only intended files are modified or untracked before the final commit.

- [ ] **Step 4: Manual phone-width check**

Run: `Start-Process .\index.html`

Expected:

- Page first screen is the calculator.
- Controls do not overlap at phone width.
- A full week of `08:00` to `18:30` shows `40:00`.
- A full week of `08:00` to `18:00` shows `37:30` and `还差 2:30`.
- Export/import works after refresh.

- [ ] **Step 5: Commit**

Run:

```bash
git add README.md
git commit -m "docs: add usage and deployment notes"
```

- [ ] **Step 6: Final status check**

Run:

```bash
git status --short
git log --oneline -5
```

Expected: clean working tree and recent commits for calculation core, UI, persistence, backup, and docs.

---

## Self-Review Notes

- Spec coverage: Tasks cover weekday tracking, arrival/departure fields, 08:00 effective start, lunch and dinner/rest deductions, weekly 40-hour summary, localStorage, JSON backup import/export, invalid/incomplete states, GitHub Pages-compatible static deployment, and README storage limitations.
- Scope check: The plan stays within a single static web app and does not add backend sync, authentication, weekend tracking, payroll rules, or cloud storage.
- Type consistency: Task interfaces use the same function names throughout: `calculateWorkedMinutes`, `getWeekDays`, `formatMinutes`, `loadEntries`, `saveEntries`, `createBackupPayload`, `parseBackupPayload`, and `mergeEntries`.
- Implementation note: `subtractOverlap` is kept as a pure helper for single-break tests. `calculateWorkedMinutes` subtracts lunch and dinner/rest overlaps from the original effective interval so one break deduction cannot shift the next break window.
