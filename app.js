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
