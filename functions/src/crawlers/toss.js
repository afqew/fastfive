const axios = require('axios');
const { normalizeJob } = require('../normalize');

const API_URL = 'https://api-public.toss.im/api/v3/ipd-eggnog/career/jobs';

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36',
  'Accept-Language': 'ko-KR,ko;q=0.9',
  Accept: 'application/json, text/plain, */*',
  Referer: 'https://toss.im/career/jobs',
};

async function crawlToss(config = {}) {
  console.log('[Toss Careers] crawl start');
  const res = await axios.get(API_URL, { headers: HEADERS, timeout: 20000 });
  const jobs = parseTossRows(res.data?.success || []);
  console.log(`[Toss Careers] collected: ${jobs.length}`);
  return jobs.slice(0, config.toss?.maxItems || 500);
}

function parseTossRows(rows) {
  return (Array.isArray(rows) ? rows : [])
    .map(row => {
      const metadata = parseMetadata(row.metadata);
      const title = cleanText(row.title);
      const id = row.id || row.requisition_id;
      const company = cleanText(metadata.company || 'Toss');
      const employmentType = cleanText(metadata.employmentType || '');
      const category = cleanText(metadata.category || '');
      const description = cleanText(`${title} ${company} ${employmentType} ${category} ${metadata.description || ''} ${metadata.searchKeywords || ''}`);
      const deadline = metadata.expiryDate || null;
      const hidden = metadata.shouldHiddenForList === true || metadata.shouldHiddenForList === 'true';

      if (!id || !title || hidden) return null;

      return normalizeJob({
        id,
        title,
        company,
        location: normalizeLocation(row.location?.name),
        experience: parseExperience(description),
        skills: [category, ...splitList(metadata.keywords), ...splitList(metadata.searchKeywords)].filter(Boolean).slice(0, 6),
        deadline,
        url: row.absolute_url || `https://toss.im/career/job-detail?gh_jid=${id}`,
        description,
        isRemote: /재택|원격|remote/i.test(description),
        employmentType: /인턴|\bintern(?:ship)?\b/i.test(employmentType) ? '인턴' : employmentType,
        sourceName: 'Toss Careers',
      }, 'toss');
    })
    .filter(Boolean);
}

function parseMetadata(items) {
  const meta = {};
  for (const item of Array.isArray(items) ? items : []) {
    const name = String(item.name || '').toLowerCase();
    const value = item.value;
    if (isEmptyMetadataValue(value)) continue;

    if (name.includes('employment_type') || name.includes('고용_형태')) meta.employmentType = value;
    else if ((name.includes('자회사') || name.includes('계열사')) && !meta.company) meta.company = value;
    else if (name.includes('job category')) meta.category = value;
    else if (name.includes('job description')) meta.description = value;
    else if (name.includes('외부 노출용 키워드')) meta.keywords = value;
    else if (name.includes('검색에 쓰일 키워드')) meta.searchKeywords = value;
    else if (name.includes('클로징 일자')) meta.expiryDate = normalizeDate(value);
    else if (name.includes('미노출')) meta.shouldHiddenForList = value;
  }
  return meta;
}

function isEmptyMetadataValue(value) {
  if (value === null || value === undefined || value === '') return true;
  if (Array.isArray(value) && value.length === 0) return true;
  return false;
}

function parseExperience(text) {
  if (/인턴|intern|신입/i.test(text)) return '신입';
  if (/경력/i.test(text)) return '경력';
  return '';
}

function normalizeLocation(value) {
  const text = cleanText(value);
  if (/seoul/i.test(text)) return '서울';
  if (/busan/i.test(text)) return '부산';
  return text;
}

function splitList(value) {
  return String(value || '')
    .split(/[,#/]/)
    .map(cleanText)
    .filter(Boolean);
}

function normalizeDate(value) {
  if (!value) return null;
  const match = String(value).match(/(20\d{2})[-./](\d{1,2})[-./](\d{1,2})/);
  if (!match) return null;
  return `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`;
}

function cleanText(value) {
  return String(value || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

module.exports = { crawlToss, parseTossRows };
