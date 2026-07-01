const axios = require('axios');
const cheerio = require('cheerio');
const { normalizeJob } = require('../normalize');
const { getSearchKeywords, isInternMode } = require('../searchProfile');

// 사람인 API Key 없을 때: HTML 파싱으로 크롤링
// API Key 생기면 crawlSaraminAPI()로 교체 가능
async function crawlSaramin(config) {
  const jobs = [];
  const cfg = config.saramin;
  const keywords = getSearchKeywords(config);
  const searchMode = keywords.length > 0 || isInternMode(config);

  console.log('[사람인] 크롤링 시작 (HTML 파싱)');

  try {
    if (searchMode) {
      const terms = keywords.length > 0 ? keywords : ['인턴'];
      const seen = new Set();
      const maxPages = cfg.maxPages || 50;
      for (const keyword of terms) {
        let emptyPages = 0;
        for (let page = 1; page <= maxPages; page++) {
          const url = buildSearchUrl(keyword, page);
          const pageJobs = await fetchPage(url, `${keyword}/${page}`);
          let added = 0;
          for (const job of pageJobs) {
            if (!seen.has(job.id)) {
              seen.add(job.id);
              jobs.push(job);
              added++;
            }
          }

          if (pageJobs.length === 0 || added === 0) emptyPages++;
          else emptyPages = 0;
          if (emptyPages >= 2 || pageJobs.length < 10) break;
          await sleep(800);
        }
      }
    } else {
      const maxPages = cfg.maxPages || 50;
      for (let page = 1; page <= maxPages; page++) {
        const url = buildUrl(cfg, page);
        const pageJobs = await fetchPage(url, page);
        jobs.push(...pageJobs);
        if (pageJobs.length < 10) break;
        await sleep(1000);
      }
    }
    console.log(`[사람인] 수집 완료: ${jobs.length}개`);
    return jobs;
  } catch (err) {
    console.error('[사람인] 크롤링 오류:', err.message);
    return [];
  }
}

function buildSearchUrl(keyword, page) {
  const params = new URLSearchParams({
    searchword: keyword,
    recruitPage: page,
  });
  return `https://www.saramin.co.kr/zf_user/search/recruit?${params}`;
}

function buildUrl(cfg, page) {
  const params = new URLSearchParams({
    job_type: cfg.jobType,
    loc_mcd: cfg.loc_mcd,
    sort: cfg.sortType,
    page,
  });
  return `https://www.saramin.co.kr/zf_user/jobs/list/domestic?${params}`;
}

async function fetchPage(url, pageNum) {
  const res = await axios.get(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0',
      'Accept-Language': 'ko-KR,ko;q=0.9',
      'Accept': 'text/html,application/xhtml+xml',
      'Referer': 'https://www.saramin.co.kr/',
    },
    timeout: 15000,
  });

  const $ = cheerio.load(res.data);
  const jobs = [];

  $('.item_recruit').each((_, el) => {
    try {
      const job = parseSaraminItem($, el);
      if (job) jobs.push(job);
    } catch (e) {
      // 파싱 실패 항목은 스킵
    }
  });

  console.log(`[사람인] 페이지 ${pageNum}: ${jobs.length}개`);
  return jobs;
}

function parseSaraminItem($, el) {
  const $el = $(el);

  const titleEl = $el.find('.job_tit a');
  const title = titleEl.text().trim();
  const href = titleEl.attr('href') || '';
  const jobId = href.match(/rec_idx=(\d+)/)?.[1] || Date.now().toString();

  const company = $el.find('.corp_name a').first().text().trim();
  const location = $el.find('.job_condition span').eq(0).text().trim();
  const experience = $el.find('.job_condition span').eq(1).text().trim() || '경력무관';
  const education = $el.find('.job_condition span').eq(2).text().trim();
  const employmentType = $el.find('.job_condition span').eq(3).text().trim() || '정규직';

  const deadlineText = $el.find('.job_date .date').text().trim();
  const deadline = parseDeadline(deadlineText);

  const skillTags = [];
  $el.find('.job_sector a').each((_, tag) => {
    skillTags.push($(tag).text().trim());
  });

  const isRemote = location.includes('원격') || location.includes('재택') ||
    skillTags.some(t => t.includes('재택') || t.includes('원격'));

  if (!title || !company) return null;

  const raw = {
    id: jobId,
    title,
    company,
    location,
    experience,
    skills: skillTags,
    deadline,
    url: href.startsWith('http') ? href : `https://www.saramin.co.kr${href}`,
    description: title,
    isRemote,
    employmentType: normalizeEmploymentType(employmentType),
  };

  return normalizeJob(raw, 'saramin');
}

function parseDeadline(text) {
  if (!text || text.includes('상시')) return null;
  if (text.includes('~')) {
    const part = text.split('~')[1]?.trim();
    if (part) {
      const year = new Date().getFullYear();
      return `${year}-${part.replace('.', '-').replace('.', '-')}`;
    }
  }
  return null;
}

function normalizeEmploymentType(text) {
  if (text.includes('정규')) return '정규직';
  if (text.includes('계약')) return '계약직';
  if (text.includes('인턴')) return '인턴';
  if (text.includes('프리')) return '프리랜서';
  return text || '정규직';
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// 사람인 API Key가 생기면 이 함수로 교체
async function crawlSaraminAPI(apiKey, config) {
  const res = await axios.get('https://oapi.saramin.co.kr/job', {
    params: {
      'access-key': apiKey,
      job_mid_cd: config.saramin.jobType,
      loc_mcd: config.saramin.loc_mcd,
      sort: 'pd',
      count: 110,
    },
    timeout: 10000,
  });
  // TODO: API 응답 파싱 (Key 생기면 구현)
  return [];
}

module.exports = { crawlSaramin };
