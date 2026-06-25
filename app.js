const START_OF_DAY = 8 * 60;
const LUNCH_START = 12 * 60;
const LUNCH_END = 13 * 60 + 30;
const DINNER_START = 17 * 60 + 30;
const DINNER_END = 18 * 60 + 30;
const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const WEEKDAY_LABELS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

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

    const normalized = {
      arrival: typeof entry.arrival === 'string' ? entry.arrival : '',
      departure: typeof entry.departure === 'string' ? entry.departure : '',
    };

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
