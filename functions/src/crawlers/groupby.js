const axios = require('axios');
const cheerio = require('cheerio');
const { normalizeJob } = require('../normalize');

const BASE_URL = 'https://groupby.kr';
const SITEMAP_URL = `${BASE_URL}/server-sitemap.xml`;

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36',
  'Accept-Language': 'ko-KR,ko;q=0.9',
};

async function crawlGroupby(config = {}) {
  console.log('[그룹바이] 크롤링 시작');
  const maxItems = config.groupby?.maxItems || 1800;
  const concurrency = Math.max(1, Math.min(8, config.groupby?.concurrency || 5));
  const sitemapItems = await fetchPositionSitemap();
  const targets = sitemapItems.slice(0, maxItems);
  const jobs = [];
  const seen = new Set();

  for (let i = 0; i < targets.length; i += concurrency) {
    const batch = targets.slice(i, i + concurrency);
    const settled = await Promise.allSettled(batch.map(item => fetchPosition(item)));
    for (const result of settled) {
      if (result.status !== 'fulfilled' || !result.value) continue;
      if (seen.has(result.value.id)) continue;
      seen.add(result.value.id);
      jobs.push(result.value);
    }
    if ((i / concurrency) % 10 === 0) {
      console.log(`[그룹바이] 상세 ${Math.min(i + concurrency, targets.length)}/${targets.length} 처리`);
    }
    await sleep(180);
  }

  console.log(`[그룹바이] 총 수집: ${jobs.length}개`);
  return jobs;
}

async function fetchPositionSitemap() {
  const res = await axios.get(SITEMAP_URL, { headers: HEADERS, timeout: 20000 });
  return [...String(res.data || '').matchAll(/<loc>https:\/\/groupby\.kr\/positions\/(\d+)<\/loc>\s*<lastmod>([^<]+)/g)]
    .map(match => ({
      id: match[1],
      url: `${BASE_URL}/positions/${match[1]}`,
      lastmod: match[2],
    }));
}

async function fetchPosition(item) {
  try {
    const res = await axios.get(item.url, { headers: HEADERS, timeout: 20000 });
    return parseGroupbyPositionHtml(res.data, item);
  } catch (err) {
    if (err.response?.status !== 410) {
      console.error(`[그룹바이] ${item.url} 실패:`, err.message);
    }
    return null;
  }
}

function parseGroupbyPositionHtml(html, item = {}) {
  const $ = cheerio.load(html);
  const jsonLd = $('script[type="application/ld+json"]')
    .map((_, el) => parseJson($(el).html()))
    .get()
    .filter(Boolean);
  const posting = jsonLd.find(data => data['@type'] === 'JobPosting');
  if (!posting) return null;

  const id = String(posting.identifier?.value || item.id || '').trim();
  const title = cleanText(posting.title || stripGroupbyTitle($('meta[property="og:title"]').attr('content')));
  const company = cleanText(posting.hiringOrganization?.name || extractCompanyFromDescription($('meta[name="description"]').attr('content')));
  const description = htmlToText([
    posting.description,
    posting.industry,
    posting.occupationalCategory,
  ].filter(Boolean).join('\n'));
  const skills = splitSkills(posting.skills);
  const location = extractLocation(posting.jobLocation);
  const employmentType = mapEmploymentType(posting.employmentType, `${title} ${description}`);
  const experience = extractExperience(posting, `${title} ${description}`);

  if (!id || !title || !company) return null;

  return normalizeJob({
    id,
    title,
    company,
    location,
    experience,
    skills,
    deadline: parseDate(posting.validThrough),
    url: posting.url || item.url || `${BASE_URL}/positions/${id}`,
    description,
    isRemote: posting.jobLocationType === 'TELECOMMUTE' || /재택|원격|remote/i.test(`${title} ${description} ${location}`),
    employmentType,
    sourceName: '그룹바이',
  }, 'groupby');
}

function parseJson(value) {
  try {
    return JSON.parse(String(value || ''));
  } catch {
    return null;
  }
}

function stripGroupbyTitle(value) {
  return String(value || '')
    .replace(/\s*채용\s*\|\s*그룹바이\s*$/i, '')
    .replace(/^(신입|경력|인턴)\s+/, '')
    .trim();
}

function extractCompanyFromDescription(value) {
  return String(value || '').match(/^(.+?)에서\s/)?.[1] || '';
}

function htmlToText(value) {
  const spaced = String(value || '').replace(/<(\/?)(h\d|p|li|ul|ol|br)([^>]*)>/gi, ' <$1$2$3> ');
  return cheerio.load(`<main>${spaced}</main>`)('main')
    .text()
    .replace(/\s+/g, ' ')
    .trim();
}

function splitSkills(value) {
  if (Array.isArray(value)) return value.map(cleanText).filter(Boolean);
  return String(value || '')
    .split(/[,/|·ㆍ]/)
    .map(cleanText)
    .filter(Boolean)
    .slice(0, 30);
}

function extractLocation(jobLocation) {
  const locations = Array.isArray(jobLocation) ? jobLocation : [jobLocation];
  return locations
    .map(item => {
      const address = item?.address || {};
      return uniqueTextParts([
        address.addressRegion,
        address.addressLocality,
        address.streetAddress,
      ]);
    })
    .filter(Boolean)[0] || '';
}

function mapEmploymentType(value, text) {
  const values = Array.isArray(value) ? value : [value];
  const raw = values.join(' ');
  if (/인턴|intern/i.test(`${raw} ${text}`)) return '인턴';
  if (/CONTRACTOR|TEMPORARY|계약/i.test(raw)) return '계약직';
  if (/PART_TIME|파트|아르바이트/i.test(raw)) return '파트타임';
  return '정규직';
}

function extractExperience(posting, text) {
  if (/인턴|intern/i.test(text)) return '인턴';
  if (/신입|entry|newcomer/i.test(text)) return '신입';

  const months = Number(posting.experienceRequirements?.monthsOfExperience);
  if (Number.isFinite(months)) {
    if (months <= 0) return '신입';
    const years = Math.max(1, Math.round(months / 12));
    return `경력 ${years}년 이상`;
  }

  const yearMatch = String(text || '').match(/경력\s*(\d+)\s*(?:년|year)/i);
  if (yearMatch) return `경력 ${yearMatch[1]}년 이상`;
  return '경력 정보 없음';
}

function parseDate(value) {
  if (!value) return null;
  const time = Date.parse(value);
  if (!Number.isFinite(time)) return null;
  return new Date(time).toISOString().slice(0, 10);
}

function cleanText(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function uniqueTextParts(parts) {
  const unique = [];
  for (const part of (parts || [])
    .map(cleanText)
    .filter(Boolean)) {
    const key = part.replace(/\s+/g, '');
    const coveredIndex = unique.findIndex(item => key.includes(item.key));
    if (coveredIndex >= 0) {
      unique.splice(coveredIndex, 1);
    }
    if (unique.some(item => item.key.includes(key))) continue;
    unique.push({ key, part });
  }
  return unique.map(item => item.part).join(' ');
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

module.exports = { crawlGroupby, parseGroupbyPositionHtml, fetchPositionSitemap };
