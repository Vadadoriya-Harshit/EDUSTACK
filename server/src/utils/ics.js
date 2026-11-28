// Minimal RFC 5545 iCalendar builder (calendar apps import the file).
const esc = (s = '') => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const stamp = (d) => new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
// Lines longer than 75 octets must be folded.
const fold = (line) => (line.length <= 75 ? line : `${line.slice(0, 75)}\r\n${line.slice(75).match(/.{1,74}/g).map((p) => ` ${p}`).join('\r\n')}`);

function buildIcs(events, name = 'EduStack') {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//EduStack//Calendar//EN', 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${esc(name)}`];
  for (const e of events) {
    const start = new Date(e.start);
    const end = e.end ? new Date(e.end) : new Date(start.getTime() + 60 * 60 * 1000);
    lines.push('BEGIN:VEVENT', `UID:${e.uid}@edustack`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`, `SUMMARY:${esc(e.title)}`);
    if (e.description) lines.push(`DESCRIPTION:${esc(e.description)}`);
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return `${lines.map(fold).join('\r\n')}\r\n`;
}

module.exports = { buildIcs, esc };
