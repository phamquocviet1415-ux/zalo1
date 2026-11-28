// Date helpers that work in the user's time zone (default Asia/Ho_Chi_Minh).

function zonedParts(date, timeZone) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(date);
  const get = (type) => Number(parts.find((p) => p.type === type).value);
  return { year: get('year'), month: get('month'), day: get('day'), hour: get('hour'), minute: get('minute') };
}

// [start, end) of the local calendar day `addDays` days after `date`, as UTC Dates.
function zonedDayRange(date, timeZone, addDays = 0) {
  const p = zonedParts(date, timeZone);
  const offsetMs = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(date.getTime() / 60000) * 60000;
  const start = new Date(Date.UTC(p.year, p.month - 1, p.day + addDays) - offsetMs);
  const end = new Date(Date.UTC(p.year, p.month - 1, p.day + addDays + 1) - offsetMs);
  return [start, end];
}

const pad = (n) => String(n).padStart(2, '0');

// "14:30 28/11/2026"
function formatDateTime(value, timeZone) {
  const p = zonedParts(new Date(value), timeZone);
  return `${pad(p.hour)}:${pad(p.minute)} ${pad(p.day)}/${pad(p.month)}/${p.year}`;
}

function formatAppointmentLine(a, timeZone) {
  const where = a.location ? ` (📍 ${a.location})` : '';
  return `• ${formatDateTime(a.startsAt, timeZone)} – ${a.title}${where}`;
}

function formatNoteLine(n) {
  const content = n.content ? `: ${n.content.length > 200 ? `${n.content.slice(0, 199)}…` : n.content}` : '';
  return `• ${n.title}${content}`;
}

module.exports = { zonedDayRange, formatDateTime, formatAppointmentLine, formatNoteLine };
