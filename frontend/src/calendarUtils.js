export function buildMonthlyCalendar(jobs) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const year = today.getFullYear();
  const month = today.getMonth();
  const firstDay = new Date(year, month, 1);
  const start = new Date(firstDay);
  start.setDate(firstDay.getDate() - firstDay.getDay());

  const eventsByDate = new Map();
  (jobs || []).forEach(job => {
    addCalendarEvent(eventsByDate, job, 'deadline', job.deadline, '마감');
    addCalendarEvent(eventsByDate, job, 'result', job.resultDate, '결과');
    addCalendarEvent(eventsByDate, job, 'planned', job.plannedDate, '지원');
    normalizeInterviewRounds(job.interviewRounds).forEach(round => {
      addCalendarEvent(eventsByDate, job, 'interview', round.date, round.label);
    });
  });

  const days = Array.from({ length: 42 }, (_, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    const key = toDateKey(date);
    return {
      key,
      date,
      events: (eventsByDate.get(key) || []).sort(compareCalendarEvents),
      inMonth: date.getMonth() === month,
      isToday: key === toDateKey(today),
    };
  });

  return {
    label: `${year}년 ${month + 1}월`,
    days,
    eventCount: days.reduce((sum, day) => sum + day.events.length, 0),
  };
}

export function getMonthlyCalendarEventCount(jobs) {
  return buildMonthlyCalendar(jobs).eventCount;
}

function addCalendarEvent(eventsByDate, job, type, value, label) {
  const date = parseCalendarDate(value);
  if (!date) return;
  const key = toDateKey(date);
  if (!eventsByDate.has(key)) eventsByDate.set(key, []);
  eventsByDate.get(key).push({ type, label, job, dateKey: key });
}

function normalizeInterviewRounds(rounds) {
  const source = Array.isArray(rounds) && rounds.length > 0
    ? rounds
    : [{ label: '1차 면접', date: '' }];

  return source
    .map((round, index) => ({
      label: round?.label || `${index + 1}차 면접`,
      date: round?.date || '',
    }))
    .filter(round => round.date);
}

function parseCalendarDate(value) {
  const raw = String(value || '').trim();
  if (!raw) return null;

  const iso = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (iso) return makeLocalDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));

  const korean = raw.match(/(20\d{2})\D{0,4}(\d{1,2})\D{0,4}(\d{1,2})/);
  if (korean) return makeLocalDate(Number(korean[1]), Number(korean[2]), Number(korean[3]));

  const monthDay = raw.match(/(\d{1,2})[./월]\s*(\d{1,2})/);
  if (monthDay) return makeLocalDate(new Date().getFullYear(), Number(monthDay[1]), Number(monthDay[2]));

  const parsed = Date.parse(raw);
  if (!Number.isFinite(parsed)) return null;
  const date = new Date(parsed);
  return makeLocalDate(date.getFullYear(), date.getMonth() + 1, date.getDate());
}

function makeLocalDate(year, month, day) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return date;
}

function toDateKey(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}

function compareCalendarEvents(a, b) {
  const order = { deadline: 0, planned: 1, interview: 2, result: 3 };
  return (order[a.type] ?? 9) - (order[b.type] ?? 9)
    || compareDeadline(a.job, b.job)
    || String(a.job.title || '').localeCompare(String(b.job.title || ''), 'ko');
}

function compareDeadline(a, b) {
  const aTime = parseCalendarDate(a?.deadline)?.getTime() ?? Number.POSITIVE_INFINITY;
  const bTime = parseCalendarDate(b?.deadline)?.getTime() ?? Number.POSITIVE_INFINITY;
  if (aTime === bTime) return 0;
  return aTime < bTime ? -1 : 1;
}
