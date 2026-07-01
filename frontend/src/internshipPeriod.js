export const INTERN_PERIOD_OPTIONS = [
  { value: 'all', label: '인턴기간 전체' },
  { value: 'summer', label: '하계/여름방학' },
  { value: 'short', label: '1~2개월' },
  { value: 'three', label: '3개월' },
  { value: 'mid', label: '4~5개월' },
  { value: 'sixPlus', label: '6개월 이상' },
  { value: 'conversion', label: '채용연계형' },
  { value: 'unknown', label: '기간 미확인' },
];

export const INTERN_PERIOD_META = {
  summer: {
    label: '하계/여름방학',
    shortLabel: '하계',
    color: 'bg-sky-50 text-sky-700 border-sky-100',
  },
  short: {
    label: '1~2개월',
    shortLabel: '1~2개월',
    color: 'bg-teal-50 text-teal-700 border-teal-100',
  },
  three: {
    label: '3개월',
    shortLabel: '3개월',
    color: 'bg-indigo-50 text-indigo-700 border-indigo-100',
  },
  mid: {
    label: '4~5개월',
    shortLabel: '4~5개월',
    color: 'bg-purple-50 text-purple-700 border-purple-100',
  },
  sixPlus: {
    label: '6개월 이상',
    shortLabel: '6개월+',
    color: 'bg-rose-50 text-rose-700 border-rose-100',
  },
  conversion: {
    label: '채용연계형',
    shortLabel: '채용연계',
    color: 'bg-emerald-50 text-emerald-700 border-emerald-100',
  },
  unknown: {
    label: '기간 미확인',
    shortLabel: '기간미확인',
    color: 'bg-gray-50 text-gray-600 border-gray-100',
  },
};

const DURATION_IDS = ['summer', 'short', 'three', 'mid', 'sixPlus'];

export function classifyInternPeriod(job) {
  const text = normalizeText([
    job?.title,
    job?.description,
    job?.experience,
    job?.employmentType,
  ].join(' '));

  if (!isInternLike(text)) {
    return { ids: [], labels: [] };
  }

  const ids = [];

  if (/하계|여름\s*방학|summer/.test(text)) ids.push('summer');
  if (/채용\s*연계|채용연계|전환형|정규직\s*전환|conversion/.test(text)) ids.push('conversion');

  for (const month of extractMonths(text)) {
    const durationId = durationIdFromMonth(month);
    if (durationId && !ids.includes(durationId)) ids.push(durationId);
  }

  const hasDuration = ids.some(id => DURATION_IDS.includes(id));
  if (!hasDuration) ids.push('unknown');

  return {
    ids,
    labels: ids.map(id => INTERN_PERIOD_META[id]?.label || id),
  };
}

export function getInternPeriodBadges(job) {
  return classifyInternPeriod(job).ids.slice(0, 2).map(id => ({
    id,
    label: INTERN_PERIOD_META[id]?.shortLabel || id,
    color: INTERN_PERIOD_META[id]?.color || INTERN_PERIOD_META.unknown.color,
  }));
}

function extractMonths(text) {
  const months = [];
  const rangeRegex = /(\d{1,2})\s*[~-]\s*(\d{1,2})\s*(?:개월|month|months)/g;
  const singleRegex = /(\d{1,2})\s*(?:개월|month|months)/g;
  let match;

  while ((match = rangeRegex.exec(text)) !== null) {
    months.push(Number(match[1]), Number(match[2]));
  }

  while ((match = singleRegex.exec(text)) !== null) {
    months.push(Number(match[1]));
  }

  return months.filter(month => Number.isFinite(month) && month > 0 && month <= 24);
}

function durationIdFromMonth(month) {
  if (month <= 2) return 'short';
  if (month === 3) return 'three';
  if (month <= 5) return 'mid';
  return 'sixPlus';
}

function isInternLike(text) {
  return /인턴|intern|internship|어시스턴트|assistant|trainee|체험형/.test(text);
}

function normalizeText(value) {
  return String(value || '').toLowerCase();
}
