const axios = require('axios');
const cheerio = require('cheerio');
const { normalizeJob, keywordMatches } = require('../normalize');
const { getSearchKeywords } = require('../searchProfile');

const SEARCH_PAGE = 'https://www.superookie.com/jobs/search';
const API_URL = 'https://www.superookie.com/api/jobs/search';
const FALLBACK_ACCESS_TOKEN = 'kUcRqFs5AzGebxqaRLhzqWyI1wE1hj3CoDP4bCli';

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36',
  'Accept-Language': 'ko-KR,ko;q=0.9',
};

async function crawlSuperookie(config = {}) {
  console.log('[슈퍼루키] 크롤링 시작');
  const keywords = getSearchKeywords(config);
  const allJobs = [];
  const seen = new Set();

  for (const keyword of keywords) {
    try {
      const jobs = await fetchKeyword(keyword, config);
      for (const job of jobs) {
        if (!seen.has(job.id)) {
          seen.add(job.id);
          allJobs.push(job);
        }
      }
      console.log(`[슈퍼루키] "${keyword}": ${jobs.length}개`);
      await sleep(700);
    } catch (err) {
      console.error(`[슈퍼루키] "${keyword}" 오류:`, err.message);
    }
  }

  console.log(`[슈퍼루키] 총 수집: ${allJobs.length}개`);
  return allJobs;
}

async function fetchKeyword(keyword, config = {}) {
  const accessToken = await fetchAccessToken(keyword);
  const maxPages = config.superookie?.maxPages || 30;
  const pageLength = config.superookie?.pageLength || 12;
  const jobs = [];
  const seen = new Set();

  for (let page = 1; page <= maxPages; page++) {
    const res = await axios.get(API_URL, {
      headers: { ...HEADERS, Accept: 'application/json', Referer: `${SEARCH_PAGE}?q=${encodeURIComponent(keyword)}` },
      params: {
        q: keyword,
        access_token: accessToken,
        page,
        short: 1,
        page_length: pageLength,
      },
      timeout: 15000,
    });

    const pageJobs = filterByKeyword(parseSuperookieResponse(res.data), keyword);
    for (const job of pageJobs) {
      if (!seen.has(job.id)) {
        seen.add(job.id);
        jobs.push(job);
      }
    }

    if (!res.data?.data?.length || page >= Number(res.data?.last_page || page)) break;
    await sleep(400);
  }

  return jobs;
}

async function fetchAccessToken(keyword) {
  try {
    const res = await axios.get(`${SEARCH_PAGE}?q=${encodeURIComponent(keyword)}`, {
      headers: HEADERS,
      timeout: 15000,
    });
    const $ = cheerio.load(res.data);
    const scripts = $('script').map((_, el) => $(el).html() || '').get().join('\n');
    return scripts.match(/loadNext\("https:\/\/www\.superookie\.com\/api\/jobs\/search",\s*'([^']+)'/)?.[1] || FALLBACK_ACCESS_TOKEN;
  } catch {
    return FALLBACK_ACCESS_TOKEN;
  }
}

function parseSuperookieResponse(data) {
  const rows = Array.isArray(data?.data) ? data.data : [];
  return rows.map(row => {
    const title = cleanText(`${row.team_decoded || row.team || ''} ${row.job_title_decoded || row.job_title || ''}`);
    const company = cleanText(row.company_name_decoded || row.company_name || row.company?.name || '');
    const location = cleanText(row.company?.address1 || '');
    const employmentType = cleanText(row.job_level || '') || (/인턴|intern/i.test(title) ? '인턴' : '');
    const skills = Array.isArray(row.tags) ? row.tags.map(cleanText).filter(Boolean) : [];
    const description = cleanText(`${title} ${employmentType} ${skills.join(' ')}`);
    const experience = /인턴|intern/i.test(`${title} ${employmentType}`) ? '인턴' : (employmentType || '경력 정보 없음');

    return normalizeJob({
      id: row._id,
      title,
      company,
      location,
      experience,
      skills,
      deadline: parseDate(row.end_at),
      url: `https://www.superookie.com/jobs/${row._id}`,
      description,
      isRemote: /재택|원격|remote/i.test(`${title} ${location}`),
      employmentType,
    }, 'superookie');
  }).filter(job => job.id && job.title);
}

function parseDate(value) {
  if (!value) return null;
  const date = new Date(String(value).replace(' ', 'T'));
  if (Number.isNaN(date.getTime())) return null;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function cleanText(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function filterByKeyword(jobs, keyword) {
  if (!keyword) return jobs;
  return jobs.filter(job => keywordMatches(`${job.title} ${job.company} ${job.description}`.toLowerCase(), keyword));
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

module.exports = { crawlSuperookie, parseSuperookieResponse };
