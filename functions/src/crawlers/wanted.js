const axios = require('axios');
const { normalizeJob } = require('../normalize');
const { isInternMode } = require('../searchProfile');

const BASE_URL = 'https://www.wanted.co.kr/api/v4/jobs';

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0',
  'Accept': 'application/json',
  'Accept-Language': 'ko-KR,ko;q=0.9',
  'Referer': 'https://www.wanted.co.kr/',
  'Origin': 'https://www.wanted.co.kr',
  'wanted-user-country': 'KR',
  'wanted-user-language': 'ko',
};

async function crawlWanted(config) {
  const jobs = [];
  let offset = 0;
  const limit = config.wanted.limit || 100;
  const maxItems = config.wanted.maxItems || (isInternMode(config) ? 1000 : 200);

  console.log('[원티드] 크롤링 시작');

  try {
    // 여러 페이지 수집
    while (offset < maxItems) {
      const params = {
        limit,
        offset,
        country: 'kr',
        job_sort: 'job.latest_order',
      };
      if (config.wanted.jobCategoryId) {
        params['job_category_ids[]'] = config.wanted.jobCategoryId;
      }

      const res = await axios.get(BASE_URL, { params, headers: HEADERS, timeout: 10000 });
      const data = res.data?.data || [];

      if (data.length === 0) break;

      for (const item of data) {
        jobs.push(parseWantedJob(item));
      }

      // 마지막 페이지면 중단
      if (data.length < limit) break;
      offset += limit;
    }

    console.log(`[원티드] 수집 완료: ${jobs.length}개`);
    return jobs;
  } catch (err) {
    console.error('[원티드] 크롤링 오류:', err.message);
    return [];
  }
}

function parseWantedJob(item) {
  const raw = {
    id: String(item.id),
    title: item.position || '',
    company: item.company?.name || '',
    location: item.address?.location || item.address?.country || '',
    experience: formatExperience(item.annual_from, item.annual_to),
    minExperience: normalizeAnnualYear(item.annual_from),
    maxExperience: normalizeAnnualYear(item.annual_to),
    skills: (item.tags || []).map(t => t.title),
    deadline: item.due_time || null,
    url: `https://www.wanted.co.kr/wd/${item.id}`,
    description: item.detail?.intro || '',
    isRemote: (item.tags || []).some(t =>
      t.title?.includes('원격') || t.title?.includes('재택') || t.title?.includes('remote')
    ),
    employmentType: item.employment_type === 'full_time' ? '정규직' :
      item.employment_type === 'contract' ? '계약직' : '정규직',
    salary: item.salary || null,
  };
  return normalizeJob(raw, 'wanted');
}

function normalizeAnnualYear(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return null;
  if (number >= 100) return 99;
  if (number < 0) return null;
  return number;
}

function formatExperience(from, to) {
  const min = normalizeAnnualYear(from);
  const max = normalizeAnnualYear(to);

  if (min === 0 && max === 0) return '신입';
  if (min === 0 && (max === null || max >= 99)) return '경력무관';
  if (min !== null && max !== null && max < 99) return `${min}~${max}년`;
  if (min !== null) return `${min}년 이상`;
  if (max !== null && max < 99) return `${max}년 이하`;
  return '경력무관';
}

module.exports = { crawlWanted };
