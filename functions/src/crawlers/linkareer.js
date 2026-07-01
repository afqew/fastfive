const axios = require('axios');
const cheerio = require('cheerio');
const { normalizeJob, keywordMatches } = require('../normalize');
const { getSearchKeywords, isInternMode } = require('../searchProfile');

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36',
  'Accept-Language': 'ko-KR,ko;q=0.9',
};

async function crawlLinkareer(config = {}) {
  console.log('[링커리어] 크롤링 시작');
  const internMode = isInternMode(config);
  const keywords = internMode ? [] : getKeywords(config);
  const allJobs = [];
  const seen = new Set();

  if (internMode) {
    try {
      const jobs = await fetchInternCategory(config);
      for (const job of jobs) {
        if (!seen.has(job.url)) {
          seen.add(job.url);
          allJobs.push(job);
        }
      }
      console.log(`[링커리어] 인턴 카테고리: ${jobs.length}개`);
      await sleep(700);
    } catch (err) {
      console.error('[링커리어] 인턴 카테고리 오류:', err.message);
    }
  }

  for (const keyword of keywords) {
    try {
      const jobs = await fetchKeyword(keyword, config);
      for (const job of jobs) {
        if (!seen.has(job.url)) {
          seen.add(job.url);
          allJobs.push(job);
        }
      }
      console.log(`[링커리어] "${keyword}": ${jobs.length}개`);
      await sleep(700);
    } catch (err) {
      console.error(`[링커리어] "${keyword}" 오류:`, err.message);
    }
  }

  console.log(`[링커리어] 총 수집: ${allJobs.length}개`);
  return allJobs;
}

async function fetchInternCategory(config = {}) {
  return fetchPagedList(page => `https://linkareer.com/list/intern?page=${page}`, {
    maxPages: config.linkareer?.maxPages || 120,
    forceEmploymentType: '인턴',
  });
}

async function fetchKeyword(keyword, config = {}) {
  return fetchPagedList(
    page => `https://linkareer.com/list/recruit?keyword=${encodeURIComponent(keyword)}&page=${page}`,
    {
      keyword,
      maxPages: config.linkareer?.maxPages || 120,
    }
  );
}

async function fetchPagedList(buildUrl, options = {}) {
  const jobs = [];
  const seen = new Set();
  let emptyPages = 0;

  for (let page = 1; page <= options.maxPages; page++) {
    const res = await axios.get(buildUrl(page), { headers: HEADERS, timeout: 15000 });
    const pageJobs = filterByKeyword(
      parseLinkareerHtml(res.data, { forceEmploymentType: options.forceEmploymentType }),
      options.keyword
    );
    let added = 0;

    for (const job of pageJobs) {
      if (!seen.has(job.id)) {
        seen.add(job.id);
        jobs.push(job);
        added++;
      }
    }

    console.log(`[링커리어] 페이지 ${page}: ${pageJobs.length}개, 신규 ${added}개`);
    if (pageJobs.length === 0 || added === 0) emptyPages++;
    else emptyPages = 0;
    if (emptyPages >= 2 || pageJobs.length < 5) break;
    await sleep(500);
  }

  return jobs;
}

function parseLinkareerHtml(html, options = {}) {
  const $ = cheerio.load(html);
  const jobs = [];
  const seen = new Set();

  $('a[href^="/activity/"]').each((_, el) => {
    const href = $(el).attr('href') || '';
    const text = $(el).text().replace(/\s+/g, ' ').trim();
    const id = href.match(/\/activity\/(\d+)/)?.[1];
    if (!id || !text || seen.has(id)) return;
    seen.add(id);

    const { company, title } = parseTitle(text);
    if (!title) return;

    jobs.push(normalizeJob({
      id,
      title,
      company,
      location: '',
      experience: extractExperience(text),
      skills: [],
      deadline: null,
      url: `https://linkareer.com${href}`,
      description: text,
      isRemote: /원격|재택|remote/i.test(text),
      employmentType: options.forceEmploymentType || (/인턴|intern|인턴십|체험형|채용연계형/i.test(text) ? '인턴' : '정규직'),
    }, 'linkareer'));
  });

  return jobs;
}

function parseTitle(text) {
  const cleaned = text.replace(/^추천/, '').trim();
  const match = cleaned.match(/^\[([^\]]+)\]\s*(.+)$/);
  if (match) return { company: match[1].trim(), title: trimNoise(match[2]) };
  return { company: '', title: trimNoise(cleaned) };
}

function trimNoise(text) {
  return text
    .replace(/전체,\s*전체.*$/, '')
    .replace(/전체$/, '')
    .replace(/간편지원 아이콘.*$/, '')
    .trim();
}

function extractExperience(text) {
  const match = String(text || '').match(/경력\s*무관|경력무관|신입\s*[\/·,+&및-]\s*경력|경력\s*[\/·,+&및-]\s*신입|신입\s*및\s*경력|\d+\s*[~-]\s*\d+\s*년|\d+\s*년\s*(이상|이하|차 이상|부터|\+)|신입|인턴|intern/i);
  return match ? match[0] : '';
}

function getKeywords(config) {
  return getSearchKeywords(config);
}

function filterByKeyword(jobs, keyword) {
  const needle = String(keyword || '').toLowerCase();
  if (!needle) return jobs;
  return jobs.filter(job => keywordMatches(`${job.title} ${job.company} ${job.description}`.toLowerCase(), keyword));
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

module.exports = { crawlLinkareer, parseLinkareerHtml };
