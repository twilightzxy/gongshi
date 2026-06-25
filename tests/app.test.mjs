import test from 'node:test';
import assert from 'node:assert/strict';

import {
  calculateWorkedMinutes,
  createBackupPayload,
  buildWeekView,
  formatMinutes,
  getWeekDays,
  mergeEntries,
  loadEntries,
  parseBackupPayload,
  saveEntries,
  syncWeekView,
  subtractOverlap,
  timeToMinutes,
  toDateKey,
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

function createWeekSyncFixture() {
  const nodes = new Map();

  const arrivalInput = { value: '08:00' };
  const departureInput = { value: '18:30' };
  const statusLabel = { textContent: '' };
  const statusValue = { textContent: '' };

  const row = {
    classList: {
      classes: new Set(),
      toggle(name, force) {
        if (force) {
          this.classes.add(name);
        } else {
          this.classes.delete(name);
        }
      },
      contains(name) {
        return this.classes.has(name);
      },
    },
    querySelector(selector) {
      return {
        '[data-field="arrival"]': arrivalInput,
        '[data-field="departure"]': departureInput,
        '[data-status-label]': statusLabel,
        '[data-status-value]': statusValue,
      }[selector] ?? null;
    },
  };

  nodes.set('[data-week-range]', { textContent: '' });
  nodes.set('[data-week-total]', { textContent: '' });
  nodes.set('[data-week-target]', { textContent: '' });
  nodes.set('[data-week-progress]', { textContent: '' });
  nodes.set('[data-week-delta-label]', { textContent: '' });
  nodes.set('[data-week-delta]', { textContent: '' });
  nodes.set('[data-date="2026-06-22"]', row);

  return {
    root: {
      querySelector(selector) {
        return nodes.get(selector) ?? null;
      },
    },
    row,
    arrivalInput,
    departureInput,
    statusLabel,
    statusValue,
  };
}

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
    minutes: 480,
  });
});

test('partial lunch overlap only deducts the overlapping portion', () => {
  assert.deepEqual(calculateWorkedMinutes('12:30', '14:00'), {
    status: 'complete',
    minutes: 30,
  });
});

test('departure before dinner/rest only deducts lunch', () => {
  assert.deepEqual(calculateWorkedMinutes('08:00', '17:20'), {
    status: 'complete',
    minutes: 470,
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
    exportedAt: '2026-06-25T00:00:00.000Z',
    entries: {
      '2026-06-22': { arrival: '08:00', departure: '18:30' },
      'bad-date': { arrival: '08:00', departure: '18:30' },
    },
  }), {
    ok: false,
    error: 'Backup contains an invalid date key.',
  });
});

test('parseBackupPayload rejects backups with non-string entry values', () => {
  assert.deepEqual(parseBackupPayload({
    schemaVersion: 1,
    exportedAt: '2026-06-25T00:00:00.000Z',
    entries: {
      '2026-06-22': { arrival: 800, departure: '18:30' },
    },
  }), {
    ok: false,
    error: 'Backup contains an invalid entry.',
  });
});

test('parseBackupPayload rejects backups with missing or invalid exportedAt', () => {
  assert.deepEqual(parseBackupPayload({
    schemaVersion: 1,
    entries: {
      '2026-06-22': { arrival: '08:00', departure: '18:30' },
    },
  }), {
    ok: false,
    error: 'Backup exportedAt is missing or invalid.',
  });

  assert.deepEqual(parseBackupPayload({
    schemaVersion: 1,
    exportedAt: 123,
    entries: {
      '2026-06-22': { arrival: '08:00', departure: '18:30' },
    },
  }), {
    ok: false,
    error: 'Backup exportedAt is missing or invalid.',
  });

  assert.deepEqual(parseBackupPayload({
    schemaVersion: 1,
    exportedAt: 'not-a-date',
    entries: {
      '2026-06-22': { arrival: '08:00', departure: '18:30' },
    },
  }), {
    ok: false,
    error: 'Backup exportedAt is missing or invalid.',
  });
});

test('parseBackupPayload rejects semantically invalid date keys', () => {
  assert.deepEqual(parseBackupPayload({
    schemaVersion: 1,
    exportedAt: '2026-06-25T00:00:00.000Z',
    entries: {
      '2026-13-99': { arrival: '08:00', departure: '18:30' },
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

test('syncWeekView updates the changed row without replacing its inputs', () => {
  const fixture = createWeekSyncFixture();
  const view = {
    rangeText: '2026-06-22 至 2026-06-26',
    totalText: '8:00',
    targetText: '40:00',
    progressText: '8:00 / 40:00',
    remainingLabel: '还差',
    remainingText: '32:00',
    rows: [
      {
        key: '2026-06-22',
        arrival: '08:00',
        departure: '18:30',
        statusLabel: '有效工时',
        resultText: '8:00',
        result: { status: 'complete', minutes: 480 },
      },
    ],
  };

  syncWeekView(view, {
    root: fixture.root,
    changedDateKey: '2026-06-22',
  });

  assert.equal(fixture.row.classList.contains('entry-invalid'), false);
  assert.equal(fixture.statusLabel.textContent, '有效工时');
  assert.equal(fixture.statusValue.textContent, '8:00');
  assert.equal(fixture.root.querySelector('[data-week-total]').textContent, '8:00');
  assert.equal(fixture.arrivalInput.value, '08:00');
  assert.equal(fixture.departureInput.value, '18:30');
});

test('syncWeekView updates a punched field in place', () => {
  const fixture = createWeekSyncFixture();
  const view = {
    rangeText: '2026-06-22 至 2026-06-26',
    totalText: '8:00',
    targetText: '40:00',
    progressText: '8:00 / 40:00',
    remainingLabel: '还差',
    remainingText: '32:00',
    rows: [
      {
        key: '2026-06-22',
        arrival: '09:15',
        departure: '18:30',
        statusLabel: '有效工时',
        resultText: '7:15',
        result: { status: 'complete', minutes: 435 },
      },
    ],
  };

  syncWeekView(view, {
    root: fixture.root,
    changedDateKey: '2026-06-22',
    changedField: 'arrival',
  });

  assert.equal(fixture.arrivalInput.value, '09:15');
  assert.equal(fixture.departureInput.value, '18:30');
  assert.equal(fixture.statusValue.textContent, '7:15');
});

test('buildWeekView prepares the rendered week summary and row labels', () => {
  const view = buildWeekView(new Date(2026, 5, 25), {
    '2026-06-22': { arrival: '08:00', departure: '18:30' },
    '2026-06-23': { arrival: '08:00', departure: '' },
  });

  assert.equal(view.rangeText, '2026-06-22 至 2026-06-26');
  assert.equal(view.totalText, '8:00');
  assert.equal(view.targetText, '40:00');
  assert.equal(view.progressText, '8:00 / 40:00');
  assert.equal(view.remainingLabel, '还差');
  assert.equal(view.remainingText, '32:00');
  assert.equal(view.rows[0].statusLabel, '有效工时');
  assert.equal(view.rows[1].statusLabel, '未完成');
  assert.equal(view.rows[1].arrival, '08:00');
  assert.equal(view.rows[1].departure, '');
});
