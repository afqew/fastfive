const axios = require('axios');
const { normalizeJob } = require('../normalize');
const { getSearchKeywords } = require('../searchProfile');

const BASE_URL = 'https://www.rocketpunch.com/api/proxy/jobs';

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0',
  'Accept': 'application/json',
  'Referer': 'https://www.rocketpunch.com/jobs',
  'X-Requested-With': 'XMLHttpRequest',
};

async function crawlRocketpunch(config = {}) {
  console.log('[로켓펀치] 크롤링 시작');
  const allJobs = [];
  const seenIds = new Set();
  const keywords = getSearchKeywords(config);

  for (const keyword of keywords) {
    try {
      const jobs = await fetchByKeyword(keyword);
      for (const job of jobs) {
        if (!seenIds.has(job.id)) {
          seenIds.add(job.id);
          allJobs.push(job);
        }
      }
      await sleep(600);
    } catch (err) {
      console.error(`[로켓펀치] "${keyword}" 오류:`, err.message);
    }
  }

  console.log(`[로켓펀치] 수집 완료: ${allJobs.length}개`);
  return allJobs;
}

async function fetchByKeyword(keyword, maxPages = 3) {
  const jobs = [];

  for (let page = 1; page <= maxPages; page++) {
    try {
      const res = await axios.get(BASE_URL, {
        params: { sort: 'DATE_DESC', search: keyword, page },
        headers: HEADERS,
        timeout: 10000,
      });

      const items = res.data?.items || [];
      if (items.length === 0) break;

      items.forEach(item => jobs.push(parseJob(item)));
      if (items.length < 20) break;
      await sleep(400);
    } catch (err) {
      console.error(`[로켓펀치] "${keyword}" 페이지${page} 오류:`, err.message);
      break;
    }
  }

  return jobs;
}

function parseJob(item) {
  const raw = {
    id: String(item.jobId),
    title: item.jobName || item.title || '',
    company: item.companyName || '',
    location: item.address || item.location || '서울',
    experience:
      item.minCareer != null && item.maxCareer != null
        ? `${item.minCareer}~${item.maxCareer}년`
        : item.careerType === 'ANY' ? '경력무관'
        : item.careerType === 'NEW' ? '신입'
        : '경력무관',
    skills: (item.tags || item.skills || []).map(t => t.name || t).filter(Boolean),
    deadline: item.deadline || null,
    url: `https://www.rocketpunch.com/jobs/${item.jobId}`,
    description: item.summary || item.jobName || '',
    isRemote: !!(item.remote || (item.address || '').includes('원격') || (item.address || '').includes('재택')),
    employmentType: item.employmentType === 'FULL_TIME' ? '정규직'
      : item.employmentType === 'CONTRACT' ? '계약직'
      : item.employmentType === 'INTERN' ? '인턴'
      : '정규직',
    salary: item.salary || null,
  };
  return normalizeJob(raw, 'rocketpunch');
}

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

module.exports = { crawlRocketpunch };
