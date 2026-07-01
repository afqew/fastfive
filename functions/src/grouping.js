const SOURCE_QUALITY = {
  samsung: 100,
  lgcareers: 100,
  lotte: 100,
  navercareers: 100,
  kakaocareers: 100,
  toss: 100,
  cj: 100,
  skcareers: 100,
  wanted: 70,
  jobkorea: 66,
  saramin: 66,
  incruit: 64,
  catch: 62,
  linkareer: 60,
  remember: 58,
  superookie: 55,
  indieswork: 55,
  jasoseol: 50,
  naver: 20,
};

const COMPANY_NOISE = /\(주\)|㈜|주식회사|유한회사|유한책임회사|재단법인|사단법인|\b(?:inc|corp|corporation|ltd|co)\.?\b/gi;
const UNKNOWN_COMPANY = '회사명 확인 필요';
const TITLE_STOPWORDS = new Set([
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
  '사원',
  '수시채용',
  '상시채용',
  '공개채용',
]);

function buildDuplicateGroupingPatches(jobs) {
  const activeJobs = (jobs || []).filter(Boolean);
  const groups = buildDuplicateGroups(activeJobs);
  const groupedDocIds = new Set();
  const patches = [];

  for (const group of groups) {
    if (group.jobs.length <= 1) continue;
    const canonical = pickCanonicalJob(group.jobs, group.type);
    if (!canonical?._docId) continue;
    const canonicalId = canonical._docId;
    const alternateUrls = collectGroupUrls(group.jobs);
    const mergedSources = Array.from(new Set(group.jobs.map(job => cleanSource(job.source)).filter(Boolean)));
    const groupChildren = buildGroupChildren(group.jobs, canonicalId);
    const earliestDeadline = pickEarliestDeadline(group.jobs);

    for (const job of group.jobs) {
      groupedDocIds.add(job._docId);
      const isCanonical = job._docId === canonicalId;
      patches.push({
        docId: job._docId,
        patch: cleanUndefined({
          duplicateGroupId: group.id,
          duplicateGroupType: group.type,
          duplicateCanonicalId: canonicalId,
          isDuplicateCanonical: isCanonical,
          isDuplicateHidden: !isCanonical,
          groupLabel: group.label,
          duplicateCount: group.jobs.length,
          mergedSources,
          alternateUrls: isCanonical ? alternateUrls : job.alternateUrls || [],
          groupChildren: isCanonical ? groupChildren : [],
          deadline: isCanonical && earliestDeadline ? earliestDeadline : job.deadline,
        }),
      });
    }
  }

  for (const job of activeJobs) {
    if (!job._docId || groupedDocIds.has(job._docId)) continue;
    if (hasGroupingFields(job)) {
      patches.push({
        docId: job._docId,
        patch: {
          duplicateGroupId: '',
          duplicateGroupType: '',
          duplicateCanonicalId: '',
          isDuplicateCanonical: false,
          isDuplicateHidden: false,
          groupLabel: '',
          groupChildren: [],
          duplicateCount: 1,
        },
      });
    }
  }

  return patches;
}

function buildDuplicateGroups(jobs) {
  const items = jobs.filter(job => job && job._docId);
  const parents = items.map((_, index) => index);
  const groupMeta = new Map();

  const find = index => {
    let cursor = index;
    while (parents[cursor] !== cursor) {
      parents[cursor] = parents[parents[cursor]];
      cursor = parents[cursor];
    }
    return cursor;
  };

  const union = (indexes, meta) => {
    if (indexes.length <= 1) return;
    const [first, ...rest] = indexes;
    rest.forEach(index => {
      const rootA = find(first);
      const rootB = find(index);
      if (rootA !== rootB) parents[rootB] = rootA;
    });
    const root = find(first);
    const existing = groupMeta.get(root) || {};
    groupMeta.set(root, {
      type: existing.type === 'campaign' || meta.type === 'campaign' ? 'campaign' : 'duplicate',
      key: existing.key || meta.key,
      label: existing.label || meta.label,
    });
  };

  connectByKey(items, getExactDuplicateKey, key => union(key.indexes, {
    type: 'duplicate',
    key: key.key,
    label: key.label,
  }));

  connectByKey(items, getCampaignDuplicateKey, key => union(key.indexes, {
    type: 'campaign',
    key: key.key,
    label: key.label,
  }));

  const components = new Map();
  items.forEach((job, index) => {
    const root = find(index);
    if (!components.has(root)) components.set(root, []);
    components.get(root).push(job);
  });

  return Array.from(components.entries()).map(([root, groupJobs]) => {
    const meta = groupMeta.get(find(root)) || inferGroupMeta(groupJobs);
    return {
      id: `group_${hashKey(meta.key || groupJobs.map(job => job._docId).sort().join('|'))}`,
      type: meta.type || 'duplicate',
      label: meta.label || buildGroupLabel(groupJobs),
      jobs: groupJobs,
    };
  });
}

function connectByKey(items, getKey, onGroup) {
  const map = new Map();
  items.forEach((job, index) => {
    const info = getKey(job);
    if (!info?.key) return;
    if (!map.has(info.key)) map.set(info.key, { ...info, indexes: [] });
    map.get(info.key).indexes.push(index);
  });

  for (const info of map.values()) {
    if (info.indexes.length > 1) onGroup(info);
  }
}

function getExactDuplicateKey(job) {
  const company = inferCompany(job);
  const companyKey = normalizeCompany(company);
  if (!companyKey) return null;
  const titleKey = normalizeExactTitle(job.title, company);
  if (!titleKey || titleKey.length < 3) return null;
  return {
    key: `exact::${companyKey}::${titleKey}::${getEmploymentSignal(job)}`,
    label: `${company} ${titleKey}`,
  };
}

function getCampaignDuplicateKey(job) {
  const company = inferCompany(job);
  const companyKey = normalizeCompany(company);
  if (!companyKey) return null;

  const title = String(job.title || '');
  const naverTrack = title.match(/20\d{2}\s*(?:naver\s*)?(?:하계|동계|상반기|하반기)?\s*인턴십\s*[:：]?\s*(비즈니스|프로덕트)\s*트랙/i);
  if (naverTrack) {
    const year = title.match(/20\d{2}/)?.[0] || '';
    return {
      key: `campaign::${companyKey}::${year}::naver-internship::${naverTrack[1].toLowerCase()}`,
      label: `${year} ${naverTrack[1]} 트랙`,
    };
  }

  if (!isCampaignTitle(title)) return null;
  const base = normalizeCampaignBaseTitle(title, company);
  if (!base || base.length < 5) return null;
  return {
    key: `campaign::${companyKey}::${base}`,
    label: base,
  };
}

function inferGroupMeta(groupJobs) {
  const campaign = groupJobs.map(getCampaignDuplicateKey).find(Boolean);
  if (campaign) return { type: 'campaign', key: campaign.key, label: campaign.label };
  const exact = groupJobs.map(getExactDuplicateKey).find(Boolean);
  if (exact) return { type: 'duplicate', key: exact.key, label: exact.label };
  return { type: 'duplicate', key: '', label: buildGroupLabel(groupJobs) };
}

function inferCompany(job) {
  const raw = String(job.company || '').trim();
  if (raw && raw !== UNKNOWN_COMPANY && raw !== '인턴') return raw;

  const title = String(job.title || '');
  const bracket = title.match(/^\s*\[([^\]]{2,40})\]/);
  if (bracket) return bracket[1].trim();

  const split = title.match(/^\s*([^｜|·]{2,30})\s*[｜|·]/);
  if (split) return split[1].trim();
  return '';
}

function normalizeCompany(value) {
  let text = normalizeCompact(value.replace(COMPANY_NOISE, ''));
  const aliases = [
    [/^naver네이버그룹$|^네이버$|^naver$/, 'naver'],
    [/^네이버주$|^네이버그룹$/, 'naver'],
    [/^네이버웹툰네이버그룹$|^네이버웹툰유$|^네이버웹툰$/, 'naverwebtoon'],
    [/^네이버제트주$|^네이버제트$|^naverz$/, 'naverz'],
    [/^ipx네이버그룹$|^ipx$/, 'ipx'],
  ];
  for (const [pattern, replacement] of aliases) {
    if (pattern.test(text)) return replacement;
  }
  return text;
}

function normalizeExactTitle(value, companyName = '') {
  const companyTokens = new Set(splitWords(companyName));
  const clean = stripSourceSuffix(String(value || ''));
  const tokens = splitWords(clean)
    .filter(token => !companyTokens.has(token))
    .filter(token => !TITLE_STOPWORDS.has(token))
    .filter(token => !isYearToken(token));
  return Array.from(new Set(tokens)).sort().join('|');
}

function normalizeCampaignBaseTitle(value, companyName = '') {
  let text = String(value || '')
    .replace(/^\s*\[[^\]]+\]\s*/, '')
    .replace(/\s+/g, ' ')
    .trim();
  const company = String(companyName || '').replace(COMPANY_NOISE, '').trim();
  if (company) text = text.replace(new RegExp(escapeRegExp(company), 'gi'), ' ');
  text = text
    .split(/\s+-\s+/)[0]
    .replace(/\([^)]*\)\s*$/g, '')
    .replace(/\[[^\]]*\]\s*$/g, '')
    .replace(/[：:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return splitWords(text)
    .filter(token => !TITLE_STOPWORDS.has(token))
    .filter(token => !isYearToken(token) || /^20\d{2}$/.test(token))
    .join('|');
}

function isCampaignTitle(title) {
  return /(인턴십|공채|공개채용|수시채용|신입직원|신입사원|전분야\s*체험형\s*인턴|하계|동계|상반기|하반기)/i.test(String(title || ''));
}

function stripSourceSuffix(value) {
  return String(value || '')
    .replace(/전체,\s*[^|]+(?:외\s*\d+)?$/i, '')
    .replace(/마케팅기획\/전략.*$/i, '')
    .replace(/SNS\/콘텐츠마케팅.*$/i, '')
    .replace(/MD\/상품기획.*$/i, '')
    .replace(/백엔드\/서버개발.*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitWords(value) {
  return String(value || '')
    .toLowerCase()
    .replace(COMPANY_NOISE, ' ')
    .replace(/[\[\](){}【】〈〉<>]/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .split(/\s+/)
    .map(token => normalizeToken(token))
    .filter(token => token.length >= 2);
}

function normalizeToken(token) {
  return String(token || '')
    .trim()
    .replace(/^naver$/, '네이버')
    .replace(/^naverz$/, '네이버제트')
    .replace(/^정규직전환형$/, '전환형')
    .replace(/^전환형인턴$/, '전환형')
    .replace(/^채용연계$/, '전환형')
    .replace(/^채용전환$/, '전환형')
    .replace(/^채용전환형$/, '전환형')
    .replace(/^researchassistant$/, 'ra')
    .replace(/^리서치어시스턴트$/, 'ra');
}

function getEmploymentSignal(job) {
  const text = `${job.title || ''} ${job.description || ''} ${job.experience || ''} ${job.employmentType || ''}`;
  if (/인턴|\bintern(?:ship)?\b|체험형|채용연계형|채용전환형|전환형/i.test(text)) return 'intern';
  if (/신입|newcomer|entry/i.test(text)) return 'newcomer';
  if (/계약|contract/i.test(text)) return 'contract';
  return 'general';
}

function pickCanonicalJob(jobs, type) {
  return [...jobs].sort((a, b) => getCanonicalScore(b, type) - getCanonicalScore(a, type))[0];
}

function getCanonicalScore(job, type) {
  const source = cleanSource(job.source);
  let score = SOURCE_QUALITY[source] || 1;
  if (job.url) score += 5;
  if (job.deadline) score += 3;
  if (job.company) score += 2;
  if (type === 'campaign' && isBaseCampaignTitle(job.title)) score += 30;
  if (type === 'campaign') score -= Math.min(String(job.title || '').length / 20, 10);
  return score;
}

function isBaseCampaignTitle(title) {
  const value = String(title || '');
  if (/\s+-\s+/.test(value)) return false;
  const trailingParen = value.match(/\(([^)]{2,60})\)\s*$/);
  if (!trailingParen) return true;
  return /체험형|전환형|인턴|계약|정규직/i.test(trailingParen[1]);
}

function collectGroupUrls(jobs) {
  const links = [];
  for (const job of jobs) {
    addUrl(links, job.url, job.source, job.title, job.deadline);
    for (const item of Array.isArray(job.alternateUrls) ? job.alternateUrls : []) {
      addUrl(links, typeof item === 'string' ? item : item?.url, typeof item === 'string' ? '' : item?.source, job.title, job.deadline);
    }
  }
  return links.sort((a, b) => (SOURCE_QUALITY[cleanSource(b.source)] || 1) - (SOURCE_QUALITY[cleanSource(a.source)] || 1));
}

function addUrl(links, url, source, title, deadline) {
  if (!url || links.some(item => item.url === url)) return;
  links.push({ url, source: source || '', title: title || '', deadline: deadline || '' });
}

function buildGroupChildren(jobs, canonicalId) {
  const seen = new Set();
  return jobs
    .filter(job => job._docId !== canonicalId)
    .map(job => ({
      id: job._docId || job.id || '',
      title: job.title || '',
      company: job.company || '',
      source: job.source || '',
      url: job.url || '',
      deadline: job.deadline || '',
      location: job.location || '',
      employmentType: job.employmentType || '',
    }))
    .filter(item => {
      const key = `${normalizeCompact(item.title)}::${item.url}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 40);
}

function pickEarliestDeadline(jobs) {
  const dates = jobs
    .map(job => normalizeDeadline(job.deadline))
    .filter(Boolean)
    .sort();
  return dates[0] || '';
}

function normalizeDeadline(value) {
  if (!value) return '';
  const match = String(value).match(/(20\d{2})\D{0,4}(\d{1,2})\D{0,4}(\d{1,2})/);
  if (!match) return '';
  return `${match[1]}-${String(Number(match[2])).padStart(2, '0')}-${String(Number(match[3])).padStart(2, '0')}`;
}

function hasGroupingFields(job) {
  return Boolean(
    job.duplicateGroupId ||
    job.duplicateGroupType ||
    job.duplicateCanonicalId ||
    job.isDuplicateHidden ||
    job.isDuplicateCanonical ||
    (Array.isArray(job.groupChildren) && job.groupChildren.length > 0)
  );
}

function buildGroupLabel(jobs) {
  const first = jobs.find(job => job.title) || jobs[0] || {};
  return String(first.title || '').slice(0, 80);
}

function cleanSource(source) {
  return String(source || '').replace(/^naver_/, '');
}

function normalizeCompact(value) {
  return String(value || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
}

function isYearToken(token) {
  return /^20\d{2}(년|년도)?$/.test(String(token || '')) || /^\d+(기|차|년)$/.test(String(token || ''));
}

function escapeRegExp(value) {
  return String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hashKey(value) {
  let hash = 5381;
  const text = String(value || '');
  for (let i = 0; i < text.length; i += 1) {
    hash = ((hash << 5) + hash) + text.charCodeAt(i);
    hash >>>= 0;
  }
  return hash.toString(36);
}

function cleanUndefined(value) {
  return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined));
}

async function rebuildDuplicateGroups(db, options = {}) {
  const { isActiveJob, logger = console } = options;
  const snap = await db.collection('jobs').get();
  const jobs = snap.docs.map(doc => ({
    _docId: doc.id,
    id: doc.get('id') || doc.id,
    ...doc.data(),
  }));
  const activeJobs = typeof isActiveJob === 'function' ? jobs.filter(isActiveJob) : jobs;
  const patches = buildDuplicateGroupingPatches(activeJobs);

  for (let i = 0; i < patches.length; i += 450) {
    const batch = db.batch();
    for (const { docId, patch } of patches.slice(i, i + 450)) {
      batch.set(db.collection('jobs').doc(docId), patch, { merge: true });
    }
    await batch.commit();
  }

  const hiddenCount = patches.filter(item => item.patch.isDuplicateHidden).length;
  const canonicalCount = patches.filter(item => item.patch.isDuplicateCanonical).length;
  logger.log(`중복 그룹 갱신: 대표 ${canonicalCount}개, 숨김 중복 ${hiddenCount}개, 패치 ${patches.length}개`);
  return { patches: patches.length, hiddenCount, canonicalCount };
}

module.exports = {
  buildDuplicateGroupingPatches,
  rebuildDuplicateGroups,
  getCampaignDuplicateKey,
  getExactDuplicateKey,
};
