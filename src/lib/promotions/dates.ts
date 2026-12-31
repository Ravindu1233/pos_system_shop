const NO_START_DATE = new Date("0001-01-01T00:00:00.000Z");
const NO_END_DATE = new Date("9999-12-31T23:59:59.999Z");

function isValidDateOnly(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function parseOptionalDateRange(start: string, end: string) {
  if ((start && !isValidDateOnly(start)) || (end && !isValidDateOnly(end))) return null;
  if (start && end && end < start) return null;

  return {
    startsAt: start ? new Date(`${start}T00:00:00+05:30`) : NO_START_DATE,
    endsAt: end ? new Date(`${end}T23:59:59.999+05:30`) : NO_END_DATE,
  };
}
