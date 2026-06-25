const START_OF_DAY = 8 * 60;
const LUNCH_START = 12 * 60;
const LUNCH_END = 13 * 60 + 30;
const DINNER_START = 17 * 60 + 30;
const DINNER_END = 18 * 60 + 30;
const WEEK_TARGET_MINUTES = 40 * 60;
const WEEKDAY_LABELS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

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

  const start = Math.max(arrivalMinutes, START_OF_DAY);
  const end = departureMinutes;

  if (end <= start) {
    return { status: 'complete', minutes: 0 };
  }

  const lunchDeduction = Math.max(0, Math.min(end, LUNCH_END) - Math.max(start, LUNCH_START));
  const dinnerDeduction = Math.max(0, Math.min(end, DINNER_END) - Math.max(start, DINNER_START));
  const minutes = Math.max(0, end - start - lunchDeduction - dinnerDeduction);

  return { status: 'complete', minutes };
}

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

function isValidDateKey(key) {
  if (!DATE_KEY_PATTERN.test(key)) {
    return false;
  }

  const [yearText, monthText, dayText] = key.split('-');
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const candidate = new Date(Date.UTC(year, month - 1, day));

  return (
    candidate.getUTCFullYear() === year &&
    candidate.getUTCMonth() === month - 1 &&
    candidate.getUTCDate() === day
  );
}

function isValidExportedAt(exportedAt) {
  return typeof exportedAt === 'string' && !Number.isNaN(Date.parse(exportedAt));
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

  if (!isValidExportedAt(payload.exportedAt)) {
    return { ok: false, error: 'Backup exportedAt is missing or invalid.' };
  }

  if (!payload.entries || typeof payload.entries !== 'object' || Array.isArray(payload.entries)) {
    return { ok: false, error: 'Backup entries are missing or invalid.' };
  }

  const parsed = {};

  for (const [key, entry] of Object.entries(payload.entries)) {
    if (!isValidDateKey(key)) {
      return { ok: false, error: 'Backup contains an invalid date key.' };
    }

    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      return { ok: false, error: 'Backup contains an invalid entry.' };
    }

    if (
      (Object.prototype.hasOwnProperty.call(entry, 'arrival') && typeof entry.arrival !== 'string') ||
      (Object.prototype.hasOwnProperty.call(entry, 'departure') && typeof entry.departure !== 'string')
    ) {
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

const STORAGE_KEY = 'workHoursEntries';

function resolveStorage(storage) {
  if (storage) {
    return storage;
  }

  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

export function loadEntries(storage = undefined) {
  try {
    const resolvedStorage = resolveStorage(storage);
    const raw = resolvedStorage?.getItem(STORAGE_KEY);

    if (!raw) {
      return {};
    }

    const parsed = JSON.parse(raw);
    const result = parseBackupPayload({
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      entries: parsed,
    });

    return result.ok ? result.entries : {};
  } catch {
    return {};
  }
}

export function saveEntries(nextEntries, storage = undefined) {
  try {
    const resolvedStorage = resolveStorage(storage);

    if (!resolvedStorage) {
      return { ok: false, error: '当前浏览器不支持本地保存，本次打开期间仍可计算。' };
    }

    resolvedStorage.setItem(STORAGE_KEY, JSON.stringify(nextEntries));
    return { ok: true };
  } catch {
    return { ok: false, error: '无法保存到浏览器本地存储。' };
  }
}

function getResultLabel(status) {
  if (status === 'incomplete') {
    return '未完成';
  }

  if (status === 'invalid') {
    return '时间无效';
  }

  return '有效工时';
}

function normalizeWeekEntry(entry) {
  return normalizeEntry(entry);
}

export function buildWeekView(selectedDate, weekEntries = {}) {
  const weekDays = getWeekDays(selectedDate);
  let totalMinutes = 0;

  const rows = weekDays.map((day) => {
    const entry = normalizeWeekEntry(weekEntries[day.key]);
    const result = calculateWorkedMinutes(entry.arrival, entry.departure);
    totalMinutes += result.minutes;

    return {
      ...day,
      arrival: entry.arrival,
      departure: entry.departure,
      result,
      statusLabel: getResultLabel(result.status),
      resultText: formatMinutes(result.minutes),
    };
  });

  const remainingMinutes = WEEK_TARGET_MINUTES - totalMinutes;

  return {
    weekDays,
    rows,
    rangeText: `${weekDays[0].key} 至 ${weekDays[4].key}`,
    totalMinutes,
    totalText: formatMinutes(totalMinutes),
    targetMinutes: WEEK_TARGET_MINUTES,
    targetText: formatMinutes(WEEK_TARGET_MINUTES),
    progressText: `${formatMinutes(totalMinutes)} / ${formatMinutes(WEEK_TARGET_MINUTES)}`,
    remainingMinutes,
    remainingLabel: remainingMinutes >= 0 ? '还差' : '已超',
    remainingText: formatMinutes(Math.abs(remainingMinutes)),
  };
}

let selectedDate = new Date();
let entries = {};
let canPersist = true;

function getEntry(key) {
  return entries[key] || { arrival: '', departure: '' };
}

function createLabelField(id, labelText, value, fieldName) {
  const field = document.createElement('label');
  field.className = 'field';
  field.setAttribute('for', id);

  const span = document.createElement('span');
  span.textContent = labelText;

  const input = document.createElement('input');
  input.id = id;
  input.type = 'time';
  input.value = value;
  input.dataset.field = fieldName;

  field.append(span, input);
  return field;
}

function createEntryRow(row) {
  const article = document.createElement('article');
  article.className = `entry${row.result.status === 'invalid' ? ' entry-invalid' : ''}`;
  article.dataset.date = row.key;

  const head = document.createElement('header');
  head.className = 'entry-head';

  const titleWrap = document.createElement('div');
  titleWrap.className = 'entry-title-wrap';

  const weekday = document.createElement('p');
  weekday.className = 'entry-weekday';
  weekday.textContent = row.weekday;

  const date = document.createElement('p');
  date.className = 'entry-date';
  date.textContent = row.key;

  titleWrap.append(weekday, date);

  const statusWrap = document.createElement('div');
  statusWrap.className = 'entry-status';

  const statusLabel = document.createElement('span');
  statusLabel.dataset.statusLabel = 'true';
  statusLabel.textContent = row.statusLabel;

  const statusValue = document.createElement('strong');
  statusValue.dataset.statusValue = 'true';
  statusValue.textContent = row.resultText;

  statusWrap.append(statusLabel, statusValue);
  head.append(titleWrap, statusWrap);

  const fields = document.createElement('div');
  fields.className = 'entry-fields';
  fields.append(
    createLabelField(`arrival-${row.key}`, '到达', row.arrival, 'arrival'),
    createLabelField(`departure-${row.key}`, '离开', row.departure, 'departure'),
  );

  const actions = document.createElement('div');
  actions.className = 'entry-actions';

  const nowArrival = document.createElement('button');
  nowArrival.type = 'button';
  nowArrival.dataset.punch = 'arrival';
  nowArrival.textContent = '现在到达';

  const nowDeparture = document.createElement('button');
  nowDeparture.type = 'button';
  nowDeparture.dataset.punch = 'departure';
  nowDeparture.textContent = '现在离开';

  actions.append(nowArrival, nowDeparture);

  article.append(head, fields, actions);
  return article;
}

function setText(selector, text, root = globalThis.document) {
  const element = root?.querySelector?.(selector);
  if (element) {
    element.textContent = text;
  }
}

function setStatus(message) {
  setText('[data-status]', message);
}

function captureFocusedEntryField(root = globalThis.document) {
  const activeElement = root?.activeElement;

  if (!activeElement?.closest) {
    return null;
  }

  const row = activeElement.closest('[data-date]');
  const field = activeElement.dataset?.field;

  if (!row || !field) {
    return null;
  }

  return {
    dateKey: row.dataset.date,
    field,
  };
}

function restoreFocusedEntryField(root = globalThis.document, focusState = null) {
  if (!focusState?.dateKey || !focusState.field || !root?.querySelector) {
    return;
  }

  const field = root.querySelector(
    `[data-date="${focusState.dateKey}"] [data-field="${focusState.field}"]`,
  );

  field?.focus?.();
}

function syncWeekSummary(view, root = globalThis.document) {
  if (!root?.querySelector) {
    return;
  }

  setText('[data-week-range]', view.rangeText, root);
  setText('[data-week-total]', view.totalText, root);
  setText('[data-week-target]', view.targetText, root);
  setText('[data-week-progress]', view.progressText, root);
  setText('[data-week-delta-label]', view.remainingLabel, root);
  setText('[data-week-delta]', view.remainingText, root);
}

function updateRowInPlace(rowElement, rowView, changedField = null) {
  rowElement.classList.toggle('entry-invalid', rowView.result.status === 'invalid');

  const statusLabel = rowElement.querySelector('[data-status-label]');
  if (statusLabel) {
    statusLabel.textContent = rowView.statusLabel;
  }

  const statusValue = rowElement.querySelector('[data-status-value]');
  if (statusValue) {
    statusValue.textContent = rowView.resultText;
  }

  if (changedField) {
    const fieldInput = rowElement.querySelector(`[data-field="${changedField}"]`);
    if (fieldInput) {
      fieldInput.value = rowView[changedField];
    }
  }
}

export function syncWeekView(view, { root = globalThis.document, changedDateKey = null, changedField = null } = {}) {
  syncWeekSummary(view, root);

  if (!changedDateKey || !root?.querySelector) {
    return;
  }

  const rowElement = root.querySelector(`[data-date="${changedDateKey}"]`);
  const rowView = view.rows.find((row) => row.key === changedDateKey);

  if (rowElement && rowView) {
    updateRowInPlace(rowElement, rowView, changedField);
  }
}

function persistAndRender(message = '', { fullRender = false, changedDateKey = null, changedField = null } = {}) {
  const saveResult = saveEntries(entries);
  canPersist = saveResult.ok;

  if (fullRender) {
    const focusedField = captureFocusedEntryField();
    render();
    restoreFocusedEntryField(globalThis.document, focusedField);
  } else {
    syncWeekView(buildWeekView(selectedDate, entries), { changedDateKey, changedField });
  }

  setStatus(saveResult.ok ? message : saveResult.error);
}

function exportBackup() {
  const payload = createBackupPayload(entries);
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `work-hours-backup-${toDateKey(new Date())}.json`;
  document.body.append(anchor);

  try {
    anchor.click();
  } finally {
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  setStatus('备份已导出。');
}

async function importBackup(file) {
  if (!file) {
    return;
  }

  try {
    const text = await file.text();
    const payload = JSON.parse(text);
    const parsed = parseBackupPayload(payload);

    if (!parsed.ok) {
      setStatus('备份文件格式不正确。');
      return;
    }

    entries = mergeEntries(entries, parsed.entries);
    persistAndRender('备份已导入。', { fullRender: true });
  } catch {
    setStatus('无法读取备份文件。');
  }
}

function updateEntry(dateKey, field, value, syncOptions = {}) {
  entries = {
    ...entries,
    [dateKey]: {
      ...getEntry(dateKey),
      [field]: value,
    },
  };
  persistAndRender('', { changedDateKey: dateKey, changedField: syncOptions.changedField ?? null });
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
  persistAndRender('已清空本周。', { fullRender: true });
}

function bindEvents() {
  document.addEventListener('input', (event) => {
    const input = event.target.closest('[data-field]');
    if (!input) {
      return;
    }

    const row = input.closest('[data-date]');
    if (!row) {
      return;
    }

    updateEntry(row.dataset.date, input.dataset.field, input.value);
  });

  document.addEventListener('click', (event) => {
    const punchButton = event.target.closest('[data-punch]');
    if (punchButton) {
      const row = punchButton.closest('[data-date]');
      if (!row) {
        return;
      }

      updateEntry(row.dataset.date, punchButton.dataset.punch, currentTimeValue(), {
        changedField: punchButton.dataset.punch,
      });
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

    if (actionButton.dataset.action === 'export-backup') {
      exportBackup();
    }
  });

  document.querySelector('[data-import-file]')?.addEventListener('change', (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    void importBackup(file);
  });
}

function render() {
  const view = buildWeekView(selectedDate, entries);
  syncWeekView(view);

  const list = document.querySelector('[data-entry-list]');
  if (!list) {
    return;
  }

  list.replaceChildren(...view.rows.map(createEntryRow));
}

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

if (typeof document !== 'undefined') {
  initApp();
}
