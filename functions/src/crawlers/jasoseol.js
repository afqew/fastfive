const axios = require('axios');
const { normalizeJob, keywordMatches } = require('../normalize');
const { getSearchKeywords } = require('../searchProfile');

const API_URL = 'https://jasoseol.com/api/v1/employment_companies';

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36',
  'Accept-Language': 'ko-KR,ko;q=0.9',
  Accept: 'application/json',
  Referer: 'https://jasoseol.com/recruit',
};

async function crawlJasoseol(config = {}) {
  console.log('[자소설닷컴] 크롤링 시작');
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
      console.log(`[자소설닷컴] "${keyword}": ${jobs.length}개`);
      await sleep(700);
    } catch (err) {
      console.error(`[자소설닷컴] "${keyword}" 오류:`, err.message);
    }
  }

  console.log(`[자소설닷컴] 총 수집: ${allJobs.length}개`);
  return allJobs;
}

async function fetchKeyword(keyword, config = {}) {
  const maxPages = config.jasoseol?.maxPages || 50;
  const jobs = [];
  const seen = new Set();

  for (let page = 1; page <= maxPages; page++) {
    const res = await axios.get(API_URL, {
      headers: HEADERS,
      params: {
        keyword,
        page,
        per_page: 100,
      },
      timeout: 15000,
    });

    const rows = Array.isArray(res.data) ? res.data : [];
    const pageJobs = filterByKeyword(parseJasoseolRows(rows), keyword);
    for (const job of pageJobs) {
      if (!seen.has(job.id)) {
        seen.add(job.id);
        jobs.push(job);
      }
    }

    if (rows.length === 0) break;
    await sleep(400);
  }

  return jobs;
}

function parseJasoseolRows(rows) {
  return rows.map(row => {
    const title = cleanText(row.title);
    const company = cleanText(row.name || row.company_group?.name || '');
    const fields = Array.isArray(row.employments)
      ? row.employments.map(item => cleanText(item.field || item.duty_category || '')).filter(Boolean)
      : [];
    const description = cleanText(`${title} ${company} ${fields.join(' ')} ${JSON.stringify(row.employments || [])}`);

    return normalizeJob({
      id: row.id,
      title,
      company,
      location: '',
      experience: /인턴|intern/i.test(description) ? '인턴' : '',
      skills: fields.slice(0, 6),
      deadline: parseDate(row.end_time),
      url: `https://jasoseol.com/recruit/${row.id}`,
      description,
      isRemote: /재택|원격|remote/i.test(description),
      employmentType: /인턴|intern/i.test(description) ? '인턴' : '',
    }, 'jasoseol');
  }).filter(job => job.id && job.title);
}

function parseDate(value) {
  if (!value) return null;
  const date = new Date(value);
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

module.exports = { crawlJasoseol, parseJasoseolRows };
