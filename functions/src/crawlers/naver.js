const axios = require('axios');
const cheerio = require('cheerio');
const crypto = require('crypto');
const { normalizeJob } = require('../normalize');
const { cleanList, getSearchKeywords, isInternMode } = require('../searchProfile');

const NAVER_API = 'https://s.search.naver.com/p/c/career/search.naver';

const SOURCE_PATTERNS = [
  { pattern: /wanted\.co\.kr/, source: 'wanted', name: '원티드' },
  { pattern: /saramin\.co\.kr/, source: 'saramin', name: '사람인' },
  { pattern: /jobkorea\.co\.kr/, source: 'jobkorea', name: '잡코리아' },
  { pattern: /linkareer\.com/, source: 'linkareer', name: '링커리어' },
  { pattern: /catch\.co\.kr/, source: 'catch', name: '캐치' },
  { pattern: /superookie\.com/, source: 'superookie', name: '슈퍼루키' },
  { pattern: /inthiswork\.com|indieswork/i, source: 'indieswork', name: '인디스워크' },
  { pattern: /rocketpunch\.com/, source: 'rocketpunch', name: '로켓펀치' },
  { pattern: /career\.rememberapp\.co\.kr/, source: 'remember', name: '리멤버' },
  { pattern: /incruit\.com/, source: 'incruit', name: '인크루트' },
  { pattern: /peoplenjob\.com/, source: 'peoplenjob', name: '피플앤잡' },
  { pattern: /jasoseol\.com/, source: 'jasoseol', name: '자소설닷컴' },
];

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36',
  Accept: 'application/json, text/javascript, */*',
  'Accept-Language': 'ko-KR,ko;q=0.9,en;q=0.8',
};

async function crawlNaver(config = {}) {
  console.log('[네이버] 크롤링 시작');

  const targets = buildSearchTargets(config);
  const maxPages = config.naver?.maxPages || 5;
  const includeClosed = !!config.naver?.includeClosed;
  const allJobs = [];
  const seenUrls = new Set();

  for (const target of targets) {
    try {
      const jobs = await searchTarget(target, { maxPages, includeClosed });
      let added = 0;
      for (const job of jobs) {
        if (!seenUrls.has(job.url)) {
          seenUrls.add(job.url);
          allJobs.push(job);
          added++;
        }
      }
      console.log(`[네이버] "${target.label}": ${jobs.length}개 수집, ${added}개 신규`);
      await sleep(700 + Math.random() * 300);
    } catch (err) {
      console.error(`[네이버] "${target.label}" 오류:`, err.message);
    }
  }

  console.log(`[네이버] 총 수집: ${allJobs.length}개`);
  return allJobs;
}

function buildSearchTargets(config) {
  const targets = [];
  const urls = Array.isArray(config.naver?.urls) ? config.naver.urls : [];
  for (const url of urls) {
    if (typeof url === 'string' && url.trim()) {
      targets.push({ type: 'url', label: getQueryLabelFromUrl(url), url: url.trim() });
    }
  }

  const keywords = getSearchKeywords(config);

  const locations = cleanList(config.filters?.locations);
  const keywordQueries = keywords.map(keyword => {
    const locationPrefix = locations.length > 0 ? `${locations[0]} ` : '';
    return `${locationPrefix}${keyword} 채용`;
  });

  if (keywordQueries.length === 0 && isInternMode(config)) {
    keywordQueries.push('인턴 채용');
  }

  for (const query of keywordQueries) {
    if (!targets.some(target => target.type === 'query' && target.query === query)) {
      targets.push({ type: 'query', label: query, query });
    }
  }

  return targets;
}

async function searchTarget(target, options) {
  const jobs = [];
  for (let page = 0; page < options.maxPages; page++) {
    const start = page * 10 + 1;
    const pageJobs = await fetchPage(target, start, options);
    jobs.push(...pageJobs);
    if (pageJobs.length < 5) break;
    await sleep(400 + Math.random() * 200);
  }
  return jobs;
}

async function fetchPage(target, start, options) {
  const { apiUrl, referer } = buildApiRequest(target, start);
  const res = await axios.get(apiUrl, {
    headers: { ...HEADERS, Referer: referer },
    timeout: 12000,
  });

  const collection = res.data?.collection;
  const html = collection?.[0]?.html;
  if (!collection || !html) return [];

  return parseNaverHtml(html, { includeClosed: options.includeClosed });
}

function buildApiRequest(target, start) {
  if (target.type === 'url') {
    const original = new URL(target.url);
    const params = new URLSearchParams(original.searchParams);
    params.set('api_type', '1');
    params.set('start', String(start));
    if (!params.get('where')) params.set('where', 'pc_bridge_list');
    if (!params.get('so')) params.set('so', 'relevance.desc');
    return {
      apiUrl: `${NAVER_API}?${params}`,
      referer: original.toString(),
    };
  }

  const params = new URLSearchParams({
    api_type: '1',
    query: target.query,
    so: 'relevance.desc',
    start: String(start),
    where: 'pc_bridge_list',
    location: '',
    job: '',
    employment: '',
    career: '',
  });

  return {
    apiUrl: `${NAVER_API}?${params}`,
    referer: `https://s.search.naver.com/p/career/47/search.naver?query=${encodeURIComponent(target.query)}&where=pc_bridge_list`,
  };
}

function parseNaverHtml(html, options = {}) {
  const $ = cheerio.load(html);
  const jobs = [];
  const processedUrls = new Set();

  $('[titleHref], [titlehref]').each((_, el) => {
    const attribs = el.attribs || {};
    const titleHref = getAttr(attribs, 'titleHref');
    const titleText = getAttr(attribs, 'titleText');
    const profileText = getAttr(attribs, 'profileText');
    const fullText = $(el).text().replace(/\s+/g, ' ').trim();

    const job = buildJobFromNaverItem({ titleHref, titleText, profileText, fullText, includeClosed: options.includeClosed });
    if (job && !processedUrls.has(job.url)) {
      processedUrls.add(job.url);
      jobs.push(job);
    }
  });

  // 일부 응답은 titleHref 속성 없이 a 태그만 내려온다.
  $('a[href]').each((_, el) => {
    const href = $(el).attr('href') || '';
    const text = $(el).text().replace(/\s+/g, ' ').trim();
    if (!href || !text || processedUrls.has(href) || text.includes('채용정보')) return;
    const job = buildJobFromNaverItem({
      titleHref: href,
      titleText: text,
      profileText: '',
      fullText: $(el).closest('li, article, div').text().replace(/\s+/g, ' ').trim(),
      includeClosed: options.includeClosed,
    });
    if (job && !processedUrls.has(job.url)) {
      processedUrls.add(job.url);
      jobs.push(job);
    }
  });

  return jobs;
}

function buildJobFromNaverItem({ titleHref, titleText, profileText, fullText, includeClosed }) {
  if (!titleHref || !titleText) return null;
  if (!includeClosed && /^\s*\[?마감\]?/.test(titleText)) return null;

  const sourceInfo = getSourceFromUrl(titleHref);
  if (!sourceInfo) return null;

  const parsedTitle = parseTitle(titleText);
  const meta = parseMetaText(fullText, titleText, parsedTitle.companyFromTitle, profileText);

  const raw = {
    id: extractJobId(titleHref, sourceInfo.source),
    title: parsedTitle.title,
    company: parsedTitle.companyFromTitle || meta.company,
    location: meta.location,
    experience: meta.experience,
    skills: [],
    deadline: meta.deadline,
    url: titleHref,
    description: titleText,
    isRemote: /원격|재택|remote/i.test(`${titleText} ${meta.location}`),
    employmentType: meta.employmentType || '정규직',
    sourceName: sourceInfo.name,
    viaSource: 'naver',
  };

  return normalizeJob(raw, sourceInfo.source);
}

function parseMetaText(fullText, originalTitle, companyFromTitle, profileText) {
  let text = String(fullText || '').replace(/\s+/g, ' ').trim();
  const company = companyFromTitle || extractCompanyFromFullText(text, originalTitle);

  if (company && text.startsWith(company)) text = text.slice(company.length).trim();
  const titleIndex = text.indexOf(originalTitle);
  if (titleIndex >= 0) text = text.slice(titleIndex + originalTitle.length).trim();
  if (profileText) {
    const profileIndex = text.indexOf(profileText);
    if (profileIndex >= 0) text = text.slice(0, profileIndex).trim();
  }

  const deadline = parseDeadline(text);
  const employmentType = extractFirstToken(text, ['인턴/기타', '정규직', '계약직', '인턴', '프리랜서', '파견직', '기타']);
  const experience = extractFirstToken(text, ['경력무관', '신입/경력', '신입', '경력']);

  let location = '';
  if (employmentType) {
    const idx = text.indexOf(employmentType);
    location = idx > 0 ? text.slice(0, idx).trim() : '';
  }

  return {
    company,
    location,
    employmentType: employmentType || '',
    experience: experience || '',
    deadline,
  };
}

function extractCompanyFromFullText(fullText, title) {
  const idx = fullText.indexOf(title);
  if (idx > 0) return fullText.slice(0, idx).trim();
  return '';
}

function extractFirstToken(text, tokens) {
  const found = tokens
    .map(token => ({ token, index: text.indexOf(token) }))
    .filter(item => item.index >= 0)
    .sort((a, b) => a.index - b.index || b.token.length - a.token.length)[0];
  return found?.token || '';
}

function parseTitle(text) {
  const cleaned = String(text || '').replace(/^\[마감\]\s*/, '').trim();
  const match = cleaned.match(/^\[([^\]]+)\]\s*(.+)$/);
  if (match) return { title: match[2].trim(), companyFromTitle: match[1].trim() };
  return { title: cleaned, companyFromTitle: '' };
}

function parseDeadline(text) {
  if (!text) return null;
  const match = text.match(/(\d{1,2})\.(\d{1,2})\.\([^)]+\)까지/);
  if (!match) return null;

  const now = new Date();
  let year = now.getFullYear();
  const month = Number(match[1]);
  const day = Number(match[2]);
  const candidate = new Date(year, month - 1, day, 23, 59, 59);
  if (candidate.getTime() + 30 * 24 * 60 * 60 * 1000 < now.getTime()) year++;

  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function getSourceFromUrl(url) {
  for (const sourcePattern of SOURCE_PATTERNS) {
    if (sourcePattern.pattern.test(url)) return sourcePattern;
  }
  return null;
}

function extractJobId(url, source) {
  const patterns = [
    /\/wd\/(\d+)/,
    /rec_idx=(\d+)/,
    /GI_Read\/(\d+)/,
    /RecruitInfoDetails\/(\d+)/,
    /\/activity\/(\d+)/,
    /\/jobs\/(\d+)/,
    /\/archives\/(\d+)/,
    /\/posting\/(\d+)/,
    /jobcd=(\d+)/,
  ];

  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match) return match[1];
  }

  return `${source}_${crypto.createHash('md5').update(url).digest('hex').slice(0, 16)}`;
}

function getAttr(attribs, name) {
  return attribs[name] || attribs[name.toLowerCase()] || '';
}

function getQueryLabelFromUrl(url) {
  try {
    const parsed = new URL(url);
    return parsed.searchParams.get('query') || parsed.hostname;
  } catch {
    return url;
  }
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

module.exports = { crawlNaver, parseNaverHtml };
