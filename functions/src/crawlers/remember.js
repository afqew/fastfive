const axios = require('axios');
const { normalizeJob, keywordMatches } = require('../normalize');
const { getSearchKeywords } = require('../searchProfile');

const API_URL = 'https://career-api.rememberapp.co.kr/job_postings/search';

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36',
  'Accept-Language': 'ko-KR,ko;q=0.9',
  Accept: 'application/json',
  'Content-Type': 'application/json',
  Origin: 'https://career.rememberapp.co.kr',
  Referer: 'https://career.rememberapp.co.kr/job/postings',
};

async function crawlRemember(config = {}) {
  console.log('[리멤버] 크롤링 시작');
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
      console.log(`[리멤버] "${keyword}": ${jobs.length}개`);
      await sleep(700);
    } catch (err) {
      console.error(`[리멤버] "${keyword}" 오류:`, err.message);
    }
  }

  console.log(`[리멤버] 총 수집: ${allJobs.length}개`);
  return allJobs;
}

async function fetchKeyword(keyword, config = {}) {
  const maxPages = config.remember?.maxPages || 100;
  const jobs = [];
  const seen = new Set();

  for (let page = 1; page <= maxPages; page++) {
    const res = await axios.post(API_URL, {
      search: {
        keywords: [keyword],
        includeAppliedJobPosting: false,
      },
      sort: 'starts_at_desc',
      page,
      per: 30,
    }, {
      headers: HEADERS,
      timeout: 15000,
    });

    const pageJobs = filterByKeyword(parseRememberResponse(res.data), keyword);
    for (const job of pageJobs) {
      if (!seen.has(job.id)) {
        seen.add(job.id);
        jobs.push(job);
      }
    }

    const meta = res.data?.meta || {};
    if (!res.data?.data?.length || page >= Number(meta.total_pages || meta.total_page || page)) break;
    await sleep(400);
  }

  return jobs;
}

function parseRememberResponse(data) {
  const rows = Array.isArray(data?.data) ? data.data : [];
  return rows.map(row => {
    const title = cleanText(row.title);
    const company = cleanText(row.organization?.name || row.company?.name || '');
    const location = formatLocation(row);
    const categoryText = Array.isArray(row.job_categories)
      ? row.job_categories.map(item => cleanText(item.level2 || item.level1)).filter(Boolean).join(', ')
      : '';
    const description = cleanText(`${title} ${row.job_description || ''} ${row.qualifications || ''} ${row.additional_information || ''} ${categoryText}`);

    return normalizeJob({
      id: row.id,
      title,
      company,
      location,
      experience: '',
      minExperience: normalizeExperienceNumber(row.min_experience),
      maxExperience: normalizeExperienceNumber(row.max_experience),
      skills: categoryText ? categoryText.split(', ').slice(0, 6) : [],
      deadline: parseDate(row.ends_at),
      url: `https://career.rememberapp.co.kr/job/postings/${row.id}`,
      description,
      isRemote: /재택|원격|remote/i.test(`${title} ${location} ${description}`),
      employmentType: /인턴|intern/i.test(description) ? '인턴' : '',
    }, 'remember');
  }).filter(job => job.id && job.title);
}

function formatLocation(row) {
  if (row.normalized_address?.level1) {
    return cleanText(`${row.normalized_address.level1} ${row.normalized_address.level2 || ''}`);
  }

  if (Array.isArray(row.addresses) && row.addresses.length > 0) {
    const first = row.addresses[0];
    return cleanText(`${first.address_level1 || ''} ${first.address_level2 || ''}`);
  }

  return '';
}

function normalizeExperienceNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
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

module.exports = { crawlRemember, parseRememberResponse };
