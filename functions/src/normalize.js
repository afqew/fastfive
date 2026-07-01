// 각 사이트에서 크롤링한 원본 데이터를 표준 형식으로 변환
function normalizeJob(raw, source) {
  const experienceInfo = normalizeExperience(raw);
  const experienceLabel = normalizeExperienceLabel(raw, experienceInfo);

  const now = new Date().toISOString();

  return {
    id: `${source}_${raw.id}`,
    title: raw.title || '',
    company: raw.company || '',
    location: raw.location || '',
    experience: experienceLabel || '경력 정보 없음',
    minExperience: experienceInfo.minExperience,
    maxExperience: experienceInfo.maxExperience,
    careerType: experienceInfo.careerType,
    skills: Array.isArray(raw.skills) ? raw.skills : [],
    deadline: raw.deadline || null,
    url: raw.url || '',
    description: raw.description || '',
    isRemote: raw.isRemote || false,
    employmentType: normalizeEmploymentType(raw),
    salary: raw.salary || null,
    sourceName: raw.sourceName || '',
    viaSource: raw.viaSource || '',
    source,
    firstSeenAt: raw.firstSeenAt || raw.createdAt || now,
    crawledAt: now,
  };
}

// 필터 조건에 맞는지 체크
function matchesFilter(job, filters) {
  if (!isActiveJob(job)) return false;

  // 직무 키워드 매칭 (제목 or 설명)
  const text = `${job.title} ${job.description}`.toLowerCase();
  const keywordMatch = filters.jobKeywords.length === 0 ||
    filters.jobKeywords.some(kw => keywordMatches(text, kw));
  if (!keywordMatch) return false;

  // 지역 매칭
  const locationMatch = filters.locations.length === 0 ||
    filters.locations.some(loc => job.location.includes(loc)) ||
    (filters.includeRemote && job.isRemote);
  if (!locationMatch) return false;

  // 고용형태 매칭
  const empMatch = filters.employmentTypes.length === 0 ||
    filters.employmentTypes.some(t => job.employmentType.includes(t));
  if (!empMatch) return false;

  const careerTypeMatch = matchesCareerTypes(job, filters.careerTypes || []);
  if (!careerTypeMatch) return false;

  // 기술스택 매칭
  const skillMatch = filters.requiredSkills.length === 0 ||
    filters.requiredSkills.some(skill =>
      (job.skills || []).some(s => String(s).toLowerCase().includes(String(skill).toLowerCase()))
    );
  if (!skillMatch) return false;

  // 경력 범위 매칭. 공고가 "경력"처럼 범위 없는 값만 제공하면 통과시켜서
  // 사이트별 정보 부족 때문에 과하게 누락되지 않게 한다.
  const minYears = Number.isFinite(filters.minYears) ? filters.minYears : null;
  const maxYears = Number.isFinite(filters.maxYears) ? filters.maxYears : null;
  if (minYears !== null || maxYears !== null) {
    const jobMin = Number.isFinite(job.minExperience) ? job.minExperience : null;
    const jobMax = Number.isFinite(job.maxExperience) ? job.maxExperience : null;
    if (jobMin !== null || jobMax !== null) {
      const effectiveMin = jobMin ?? 0;
      const effectiveMax = jobMax ?? 99;
      const wantedMin = minYears ?? 0;
      const wantedMax = maxYears ?? 99;
      if (effectiveMax < wantedMin || effectiveMin > wantedMax) return false;
    }
  }

  return true;
}

function matchesCareerTypes(job, careerTypes) {
  const targets = Array.isArray(careerTypes)
    ? careerTypes.map(type => String(type || '').trim()).filter(Boolean)
    : [];
  if (targets.length === 0) return true;

  const text = `${job.title || ''} ${job.description || ''} ${job.experience || ''} ${job.employmentType || ''}`;
  const parsedExperience = parseExperienceText(text);
  const careerType = String(job.careerType || parsedExperience.careerType || '').trim();
  const isIntern = /인턴|\bintern(?:ship)?\b|체험형|채용연계형|채용전환형|전환형/i.test(text);
  const isExplicitNewcomer = /신입|newcomer|entry|대졸신입|주니어|junior/i.test(text);
  const isAny = careerType === 'any' || /경력\s*무관|경력무관|무관|신입\s*[\/·,+&및-]\s*경력|경력\s*[\/·,+&및-]\s*신입|신입\s*및\s*경력|신입경력/i.test(text);
  const isExperiencedOnly = careerType === 'experienced' && !isExplicitNewcomer && !isIntern && !isAny;
  const minExperience = Number.isFinite(job.minExperience)
    ? job.minExperience
    : Number.isFinite(parsedExperience.minExperience) ? parsedExperience.minExperience : null;

  if (!isIntern && minExperience !== null && minExperience > 0 && !targets.includes('experienced')) {
    return false;
  }

  if (targets.includes('experienced')) return isExperiencedOnly;
  if (targets.includes('newcomer') && (careerType === 'newcomer' || isIntern || isExplicitNewcomer)) return true;
  if (targets.includes('any') && isAny) return true;
  if (targets.includes('unknown') && careerType === 'unknown') return true;
  return false;
}

function isActiveJob(job) {
  const deadlineTime = getDeadlineEndOfDayTime(job && job.deadline);
  if (!Number.isFinite(deadlineTime)) return true;
  return deadlineTime >= getKstTodayStartTime();
}

const DEDUP_SOURCE_QUALITY = {
  saramin: 10,
  jobkorea: 9,
  incruit: 9,
  wanted: 8,
  catch: 8,
  linkareer: 7,
  remember: 7,
  superookie: 6,
  indieswork: 6,
  jasoseol: 5,
  samsung: 10,
  lgcareers: 10,
  lotte: 10,
  navercareers: 10,
  kakaocareers: 10,
  toss: 10,
  cj: 10,
  skcareers: 10,
  groupby: 7,
  naver: 3,
};

const TITLE_DEDUP_STOPWORDS = new Set([
  '채용',
  '채용공고',
  '모집',
  '공고',
  '인턴',
  'intern',
  'internship',
  '신입',
  '경력',
  '경력무관',
  '무관',
  '정규직',
  '계약직',
  '파견직',
  '프리랜서',
  '체험형',
  '전환형',
  '채용연계형',
  '채용전환형',
  'assistant',
  '어시스턴트',
  '담당',
  '담당자',
  '부문',
  '분야',
  '직무',
  '포지션',
  '공개채용',
  '수시채용',
  '상시채용',
  '대졸',
  '대졸신입',
  'junior',
  '주니어',
  'junior급',
  '주니어급',
  '채용형',
  '년',
]);

const TITLE_DEDUP_GENERIC_TOKENS = new Set([
  '상반기',
  '하반기',
  '하계',
  '동계',
  'summer',
  'winter',
  '공채',
  '인턴십',
  '프로그램',
  'program',
  '채용연계',
  '채용전환',
]);

const TITLE_DEDUP_STRONG_SINGLE_TOKENS = new Set([
  'marketing',
  '마케팅',
  '디자인',
  '리서치',
  '브랜드',
  '콘텐츠',
  '퍼포먼스',
  '경영관리',
  '영업관리',
  '사업기획',
  '전략기획',
  '회계',
  '재무',
  '인사',
  '법무',
  'ae',
  'am',
  'bm',
  'md',
  'pm',
  'hr',
]);

const TITLE_NOISE_PREFIXES = [
  /^기업리뷰\s*상위권\s*/i,
  /^캐치추천\s*/i,
  /^추천\s*/i,
  /^삼성계열사\s*/i,
  /^대기업\s*/i,
  /^중견기업\s*/i,
  /^외국계\s*/i,
  /^스타트업\s*/i,
];

const COMPANY_ALIAS_REPLACEMENTS = [
  [/비지에프/g, 'bgf'],
  [/씨제이/g, 'cj'],
  [/에스케이/g, 'sk'],
  [/엘지/g, 'lg'],
  [/지에스/g, 'gs'],
  [/케이티/g, 'kt'],
  [/케이비/g, 'kb'],
  [/엔에이치엔/g, 'nhn'],
];

// 중복 체크용 키. 같은 회사의 같은 핵심 직무만 묶고, 마감일이 다르면 분리한다.
function getDedupKey(job) {
  const company = normalizeCompanyForDedup(job.company);
  const title = company ? normalizeTitleForDedup(job.title, job.company) : normalizeDedupText(job.title);
  const deadline = normalizeDeadline(job.deadline);
  const employmentSignal = getDedupEmploymentSignal(job);
  const fallback = normalizeDedupText(job.url || job.id || '');

  if (!title) return `missing-title::${fallback}`;
  if (company) {
    return `company-title-deadline::${company}::${title}::${employmentSignal}::${deadline || 'open'}`;
  }

  return `title-deadline::${title}::${employmentSignal}::${deadline || 'open'}`;
}

function normalizeDedupText(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[㈜()［\][\]{}]/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, '')
    .trim();
}

function applyCompanyAliases(value) {
  let text = String(value || '').toLowerCase();
  for (const [pattern, replacement] of COMPANY_ALIAS_REPLACEMENTS) {
    text = text.replace(pattern, replacement);
  }
  return text;
}

function normalizeCompanyForDedup(value) {
  const cleaned = String(value || '').replace(
    /\(주\)|㈜|주식회사|유한회사|유한책임회사|재단법인|사단법인|\b(?:inc|corp|corporation|ltd|co)\.?\b/gi,
    ''
  );
  return applyCompanyAliases(normalizeDedupText(cleaned));
}

function normalizeTitleForDedup(value, companyName = '') {
  const companyTokens = new Set(splitDedupWords(companyName));
  const tokens = splitDedupWords(stripTitleNoiseForDedup(value))
    .filter(token => !companyTokens.has(token))
    .filter(token => !TITLE_DEDUP_STOPWORDS.has(token))
    .filter(token => !isDedupYearToken(token));

  return Array.from(new Set(tokens)).sort().join('');
}

function splitDedupWords(value) {
  return applyCompanyAliases(String(value || ''))
    .toLowerCase()
    .replace(/\(주\)|㈜|주식회사|유한회사|유한책임회사|재단법인|사단법인/gi, ' ')
    .replace(/[\[\](){}【】〈〉<>]/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .split(/\s+/)
    .map(token => token.trim())
    .filter(token => token.length >= 2);
}

function stripTitleNoiseForDedup(value) {
  let text = String(value || '').replace(/\s+/g, ' ').trim();
  let changed = true;
  while (changed) {
    changed = false;
    for (const pattern of TITLE_NOISE_PREFIXES) {
      const next = text.replace(pattern, '').trim();
      if (next !== text) {
        text = next;
        changed = true;
      }
    }
  }

  return text
    .replace(/\s+[가-힣a-z0-9]+(?:\/[가-힣a-z0-9]+)+(?:,\s*[가-힣a-z0-9]+(?:\/[가-힣a-z0-9]+)+)+\s*(?:외\s*\d+)?\s*$/i, '')
    .replace(/\s+[가-힣a-z0-9]+(?:\/[가-힣a-z0-9]+)+\s*외\s*\d+\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isDedupYearToken(token) {
  return /^20\d{2}(년|년도)?$/.test(token) || /^\d+(기|차|년|년도)$/.test(token);
}

function buildKnownCompaniesForDedup(jobs) {
  const companies = new Map();
  for (const job of jobs || []) {
    const raw = String(job && job.company || '').trim();
    const key = normalizeCompanyForDedup(raw);
    if (!key || key.length < 2) continue;
    const existing = companies.get(key);
    if (!existing || raw.length > existing.raw.length) {
      companies.set(key, { key, raw });
    }
  }

  return Array.from(companies.values()).sort((a, b) => b.key.length - a.key.length);
}

function inferCompanyForDedup(job, knownCompanies = []) {
  const direct = normalizeCompanyForDedup(job && job.company);
  if (direct) return direct;

  const haystack = applyCompanyAliases(normalizeDedupText(`${job && job.title || ''} ${job && job.description || ''}`));
  if (!haystack) return '';

  for (const company of knownCompanies || []) {
    if (company.key && company.key.length >= 3 && haystack.includes(company.key)) {
      return company.key;
    }
  }

  return '';
}

function getConservativeDedupKey(job, knownCompanies = []) {
  const company = inferCompanyForDedup(job, knownCompanies);
  if (!company) return '';

  const titleInfo = getConservativeTitleInfo(job, company);
  if (!titleInfo.key) return '';

  return `conservative::${company}::${titleInfo.key}::${getDedupEmploymentSignal(job)}`;
}

function getConservativeTitleInfo(job, companyKey) {
  const title = stripTitleNoiseForDedup(job && job.title);
  const companyTokens = new Set([
    ...splitDedupWords(job && job.company),
    ...splitDedupWords(companyKey),
  ]);

  const tokens = splitDedupWords(title)
    .filter(token => !companyTokens.has(token))
    .filter(token => !TITLE_DEDUP_STOPWORDS.has(token))
    .filter(token => !isDedupYearToken(token));
  const uniqueTokens = Array.from(new Set(tokens)).sort();
  const specificTokens = uniqueTokens.filter(token => !TITLE_DEDUP_GENERIC_TOKENS.has(token));

  if (specificTokens.length >= 1 && uniqueTokens.length >= 2) {
    return { key: `role::${uniqueTokens.join('|')}`, tokens: uniqueTokens };
  }

  if (
    specificTokens.length === 1 &&
    uniqueTokens.length === 1 &&
    isStrongSingleDedupToken(specificTokens[0])
  ) {
    return { key: `role::${specificTokens[0]}`, tokens: uniqueTokens };
  }

  if (isCompanyWideRecruitmentTitle(title, uniqueTokens, specificTokens)) {
    return { key: `program::${uniqueTokens.join('|') || 'companywide'}`, tokens: uniqueTokens };
  }

  return { key: '', tokens: uniqueTokens };
}

function isStrongSingleDedupToken(token) {
  return TITLE_DEDUP_STRONG_SINGLE_TOKENS.has(token) || /^[a-z0-9]{3,}$/i.test(token) || token.length >= 4;
}

function isCompanyWideRecruitmentTitle(title, tokens, specificTokens) {
  const text = String(title || '').toLowerCase();
  if (specificTokens.length > 0) return false;
  if (!/(상반기|하반기|하계|동계|summer|winter|인턴십|채용연계형|채용전환형|공채)/i.test(text)) return false;
  if (hasMeaningfulTitleQualifier(text)) return false;
  return tokens.length > 0;
}

function hasMeaningfulTitleQualifier(title) {
  const matches = String(title || '').matchAll(/[\[(（(]([^)\]）]+)[)\]）]/g);
  for (const match of matches) {
    const tokens = splitDedupWords(match[1])
      .filter(token => !TITLE_DEDUP_STOPWORDS.has(token))
      .filter(token => !TITLE_DEDUP_GENERIC_TOKENS.has(token))
      .filter(token => !isDedupYearToken(token));
    if (tokens.length > 0) return true;
  }
  return false;
}

function areDedupDeadlinesCompatible(jobs) {
  const deadlines = new Set(
    (jobs || [])
      .map(job => normalizeDeadline(job && job.deadline))
      .filter(Boolean)
  );
  return deadlines.size <= 1;
}

function mergeJobGroup(jobs) {
  let merged = null;
  for (const job of jobs || []) {
    merged = merged ? mergeJobPair(merged, job) : { ...job };
  }
  return merged;
}

function getDedupEmploymentSignal(job) {
  const title = String(job.title || '');
  if (/인턴|\bintern(?:ship)?\b|체험형|채용연계형|채용전환형|전환형/i.test(title)) return 'intern';
  if (/신입|newcomer|entry/i.test(title)) return 'newcomer';

  const text = `${job.description || ''} ${job.experience || ''} ${job.employmentType || ''}`;
  if (/인턴|\bintern(?:ship)?\b|체험형|채용연계형|채용전환형|전환형/i.test(text)) return 'intern';
  if (/신입|newcomer|entry/i.test(text)) return 'newcomer';
  if (/계약|contract/i.test(text)) return 'contract';
  return 'general';
}

function mergeDuplicateJobs(jobs) {
  const map = new Map();

  for (const job of jobs) {
    const key = getDedupKey(job);
    const existing = map.get(key);
    map.set(key, existing ? mergeJobPair(existing, job) : { ...job });
  }

  return Array.from(map.values());
}

function mergeJobPair(a, b) {
  const primary = getJobQualityScore(b) > getJobQualityScore(a) ? b : a;
  const secondary = primary === b ? a : b;
  const altUrls = collectAlternateUrls(a, b);
  const mergedSources = Array.from(new Set([
    ...(Array.isArray(a.mergedSources) ? a.mergedSources : []),
    ...(Array.isArray(b.mergedSources) ? b.mergedSources : []),
    a.source,
    b.source,
  ].filter(Boolean)));
  const skills = Array.from(new Set([...(a.skills || []), ...(b.skills || [])].filter(Boolean)));

  return {
    ...secondary,
    ...primary,
    id: primary.id || secondary.id,
    _docId: primary._docId || secondary._docId,
    skills,
    alternateUrls: altUrls,
    mergedSources,
    duplicateCount: Math.max(altUrls.length, mergedSources.length, a.duplicateCount || 1, b.duplicateCount || 1),
    firstSeenAt: pickEarliestDate(a.firstSeenAt || a.crawledAt, b.firstSeenAt || b.crawledAt),
    crawledAt: pickLatestDate(a.crawledAt, b.crawledAt),
    description: pickLongerText(primary.description, secondary.description),
    location: primary.location || secondary.location || '',
    experience: primary.experience || secondary.experience || '',
    employmentType: primary.employmentType || secondary.employmentType || '',
    deadline: primary.deadline || secondary.deadline || null,
  };
}

function getJobQualityScore(job) {
  let score = 0;
  const source = String(job.source || '').replace(/^naver_/, '');
  score += DEDUP_SOURCE_QUALITY[source] || 1;
  if (job.company) score += 5;
  if (job.title) score += 5;
  if (job.url) score += 4;
  if (job.deadline) score += 3;
  if (job.location) score += 2;
  if (job.experience) score += 2;
  if (job.description) score += Math.min(String(job.description).length / 200, 5);
  if (Array.isArray(job.skills)) score += Math.min(job.skills.length, 5);
  if (job.viaSource !== 'naver' && !String(job.source || '').startsWith('naver_')) score += 6;
  return score;
}

function collectAlternateUrls(...jobs) {
  const urls = [];
  for (const job of jobs) {
    for (const item of Array.isArray(job.alternateUrls) ? job.alternateUrls : []) {
      const url = typeof item === 'string' ? item : item && item.url;
      if (url) urls.push({ url, source: item.source || job.source || '' });
    }
    if (job.url) urls.push({ url: job.url, source: job.source || '' });
  }

  const seen = new Set();
  return urls.filter(item => {
    const key = item.url;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function pickLatestDate(a, b) {
  const aTime = Date.parse(a || '');
  const bTime = Date.parse(b || '');
  if (!Number.isFinite(aTime)) return b || a || new Date().toISOString();
  if (!Number.isFinite(bTime)) return a || b || new Date().toISOString();
  return aTime >= bTime ? a : b;
}

function pickEarliestDate(a, b) {
  const aTime = Date.parse(a || '');
  const bTime = Date.parse(b || '');
  if (!Number.isFinite(aTime)) return b || a || new Date().toISOString();
  if (!Number.isFinite(bTime)) return a || b || new Date().toISOString();
  return aTime <= bTime ? a : b;
}

function pickLongerText(a, b) {
  return String(a || '').length >= String(b || '').length ? (a || b || '') : (b || a || '');
}

function normalizeDeadline(value) {
  if (!value) return '';
  const parts = parseDeadlineParts(value);
  if (parts) return `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;

  const time = Date.parse(value);
  if (Number.isFinite(time)) {
    return new Date(time).toISOString().slice(0, 10);
  }
  return String(value).trim().slice(0, 20);
}

function getDeadlineEndOfDayTime(value) {
  if (!value) return Number.NaN;
  const parts = parseDeadlineParts(value);
  if (parts) {
    return Date.UTC(parts.year, parts.month - 1, parts.day, 14, 59, 59, 999);
  }

  const raw = String(value).trim();
  const time = Date.parse(raw);
  if (!Number.isFinite(time)) return Number.NaN;
  return time;
}

function parseDeadlineParts(value) {
  const raw = String(value || '').trim();
  const match = raw.match(/(20\d{2})\D{0,4}(\d{1,2})\D{0,4}(\d{1,2})/);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

function getKstTodayStartTime() {
  const now = new Date(Date.now() + 9 * 60 * 60 * 1000);
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - 9 * 60 * 60 * 1000;
}

function normalizeExperience(raw) {
  if (Number.isFinite(raw.minExperience) || Number.isFinite(raw.maxExperience)) {
    const min = Number.isFinite(raw.minExperience) ? raw.minExperience : null;
    const max = Number.isFinite(raw.maxExperience) ? raw.maxExperience : null;
    return {
      minExperience: min,
      maxExperience: max,
      careerType: careerTypeFromRange(min, max),
      label: formatExperienceRange(min, max),
    };
  }

  return parseExperienceText(`${raw.experience || ''} ${raw.title || ''}`);
}

function normalizeExperienceLabel(raw, experienceInfo) {
  const rawExperience = String(raw.experience || '').replace(/\s+/g, ' ').trim();
  if (!rawExperience) return experienceInfo.label;
  if (isRepeatedTitleText(rawExperience, raw.title)) return experienceInfo.label;

  const parsedRaw = parseExperienceText(rawExperience);
  if (parsedRaw.label && isMostlyExperienceText(rawExperience)) return parsedRaw.label;
  if (rawExperience.length <= 18 && isMostlyExperienceText(rawExperience)) return rawExperience;

  return experienceInfo.label;
}

function isRepeatedTitleText(value, title) {
  const left = normalizeDedupText(value);
  const right = normalizeDedupText(title);
  if (!left || !right) return false;
  if (left === right) return true;
  return left.length >= 10 && right.length >= 10 && (left.includes(right) || right.includes(left));
}

function isMostlyExperienceText(value) {
  const cleaned = String(value || '')
    .replace(/신입|경력무관|경력|무관|인턴|intern|newcomer|entry|년|이상|이하|차|부터|[0-9~+\-/·.,\s]/gi, '')
    .trim();
  return cleaned.length <= 2;
}

function normalizeEmploymentType(raw) {
  const explicit = String(raw.employmentType || '').trim();
  if (/인턴|\bintern(?:ship)?\b/i.test(explicit)) return '인턴';
  if (/계약|contract/i.test(explicit)) return '계약직';
  if (/프리랜서|freelance/i.test(explicit)) return '프리랜서';
  if (/파견/i.test(explicit)) return '파견직';
  if (/정규|permanent|full\s*time/i.test(explicit)) return '정규직';

  const text = `${raw.title || ''} ${raw.description || ''} ${raw.experience || ''} ${raw.employmentType || ''}`;
  if (/인턴|\bintern(?:ship)?\b|체험형/i.test(text)) return '인턴';
  if (/계약|contract/i.test(text)) return '계약직';
  if (/프리랜서|freelance/i.test(text)) return '프리랜서';
  if (/파견/i.test(text)) return '파견직';
  return raw.employmentType || '정규직';
}

function keywordMatches(text, keyword) {
  const normalized = String(keyword || '').trim().toLowerCase();
  if (!normalized) return false;
  if (text.includes(normalized)) return true;

  const genericWords = new Set(['개발자', '채용', '모집', '담당자', '엔지니어', 'engineer', 'developer']);
  const tokens = normalized
    .split(/[\s,/|·]+/)
    .map(token => token.trim())
    .filter(token => token.length >= 2 && !genericWords.has(token));

  if (tokens.length === 0) return false;
  return tokens.some(token => text.includes(token));
}

function parseExperienceText(text) {
  const value = String(text || '').replace(/\s+/g, ' ');
  const hasNewcomerAndExperienced = /신입\s*[\/·,+&및-]\s*경력|경력\s*[\/·,+&및-]\s*신입|신입\s*및\s*경력|신입경력/i.test(value);
  if (/경력\s*무관|경력무관|무관/i.test(value)) {
    return { minExperience: 0, maxExperience: 99, careerType: 'any', label: '경력무관' };
  }

  let match = value.match(/(\d+)\s*[~-]\s*(\d+)\s*년/);
  if (match) {
    const min = Number(match[1]);
    const max = Number(match[2]);
    if (hasNewcomerAndExperienced) {
      return { minExperience: 0, maxExperience: max, careerType: 'any', label: `신입/경력 ${min}~${max}년` };
    }
    return { minExperience: min, maxExperience: max, careerType: 'experienced', label: `${min}~${max}년` };
  }

  match = value.match(/(\d+)\s*년\s*(이상|차 이상|이상자|부터|\+|↑)/);
  if (match) {
    const min = Number(match[1]);
    if (hasNewcomerAndExperienced) {
      return { minExperience: 0, maxExperience: 99, careerType: 'any', label: `신입/경력 ${min}년 이상` };
    }
    return { minExperience: min, maxExperience: 99, careerType: 'experienced', label: `${min}년 이상` };
  }

  match = value.match(/(\d+)\s*년\s*(이하|↓)/);
  if (match) {
    const max = Number(match[1]);
    if (hasNewcomerAndExperienced) {
      return { minExperience: 0, maxExperience: max, careerType: 'any', label: `신입/경력 ${max}년 이하` };
    }
    return { minExperience: 0, maxExperience: max, careerType: 'any', label: `${max}년 이하` };
  }

  if (hasNewcomerAndExperienced) {
    return { minExperience: 0, maxExperience: 99, careerType: 'any', label: '신입/경력' };
  }
  if (/신입|인턴|\bintern(?:ship)?\b/i.test(value)) {
    return { minExperience: 0, maxExperience: 0, careerType: 'newcomer', label: '신입' };
  }

  match = value.match(/(\d+)\s*년/);
  if (match) {
    const year = Number(match[1]);
    return { minExperience: year, maxExperience: year, careerType: 'experienced', label: `${year}년` };
  }

  if (/경력/i.test(value)) {
    return { minExperience: null, maxExperience: null, careerType: 'experienced', label: '경력' };
  }

  return { minExperience: null, maxExperience: null, careerType: 'unknown', label: '' };
}

function careerTypeFromRange(min, max) {
  if (min === 0 && max === 0) return 'newcomer';
  if (min === 0 && (max === null || max >= 99)) return 'any';
  return 'experienced';
}

function formatExperienceRange(min, max) {
  if (min === 0 && max === 0) return '신입';
  if (min === 0 && (max === null || max >= 99)) return '경력무관';
  if (min !== null && max !== null && max < 99) return `${min}~${max}년`;
  if (min !== null) return `${min}년 이상`;
  if (max !== null && max < 99) return `${max}년 이하`;
  return '';
}

module.exports = {
  normalizeJob,
  matchesFilter,
  getDedupKey,
  getConservativeDedupKey,
  buildKnownCompaniesForDedup,
  areDedupDeadlinesCompatible,
  mergeDuplicateJobs,
  mergeJobGroup,
  getJobQualityScore,
  normalizeDeadline,
  normalizeExperienceLabel,
  parseExperienceText,
  keywordMatches,
  isActiveJob,
};
