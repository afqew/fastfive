const axios = require('axios');
const cheerio = require('cheerio');
const iconv = require('iconv-lite');
const { normalizeJob, keywordMatches } = require('../normalize');
const { getSearchKeywords, isInternMode } = require('../searchProfile');

const BASE_URL = 'https://job.incruit.com/jobdb_list/searchjob.asp';

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36',
  'Accept-Language': 'ko-KR,ko;q=0.9',
  Accept: 'text/html,application/xhtml+xml',
};

async function crawlIncruit(config = {}) {
  console.log('[인크루트] 크롤링 시작');
  const internMode = isInternMode(config);
  const keywords = getSearchKeywords(config);
  const allJobs = [];
  const seen = new Set();

  if (internMode) {
    try {
      const jobs = await fetchInternCategory(config);
      for (const job of jobs) {
        if (!seen.has(job.id)) {
          seen.add(job.id);
          allJobs.push(job);
        }
      }
      console.log(`[인크루트] 인턴채용 카테고리: ${jobs.length}개`);
      await sleep(700);
    } catch (err) {
      console.error('[인크루트] 인턴채용 카테고리 오류:', err.message);
    }
  }

  for (const keyword of keywords) {
    try {
      const jobs = await fetchKeyword(keyword, config);
      for (const job of jobs) {
        if (!seen.has(job.id)) {
          seen.add(job.id);
          allJobs.push(job);
        }
      }
      console.log(`[인크루트] "${keyword}": ${jobs.length}개`);
      await sleep(700);
    } catch (err) {
      console.error(`[인크루트] "${keyword}" 오류:`, err.message);
    }
  }

  console.log(`[인크루트] 총 수집: ${allJobs.length}개`);
  return allJobs;
}

async function fetchInternCategory(config = {}) {
  const maxPages = config.incruit?.maxPages || 50;
  return fetchPagedUrl(
    page => `https://job.incruit.com/entry/searchjob.asp?jobty=4&page=${page}`,
    {
      maxPages,
      forceEmploymentType: '인턴',
    }
  );
}

async function fetchKeyword(keyword, config = {}) {
  const maxPages = config.incruit?.maxPages || 50;
  return fetchPagedUrl(
    page => buildSearchUrl(keyword, page),
    {
      keyword,
      maxPages,
    }
  );
}

async function fetchPagedUrl(buildUrl, options = {}) {
  const jobs = [];
  const seen = new Set();
  let emptyPages = 0;

  for (let page = 1; page <= options.maxPages; page++) {
    const res = await axios.get(buildUrl(page), {
      headers: HEADERS,
      responseType: 'arraybuffer',
      timeout: 15000,
    });

    const html = iconv.decode(Buffer.from(res.data), 'euc-kr');
    const pageJobs = filterByKeyword(
      parseIncruitHtml(html, { forceEmploymentType: options.forceEmploymentType }),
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

    console.log(`[인크루트] 페이지 ${page}: ${pageJobs.length}개, 신규 ${added}개`);
    if (pageJobs.length === 0 || added === 0) emptyPages++;
    else emptyPages = 0;
    if (emptyPages >= 2 || pageJobs.length < 5) break;
    await sleep(700);
  }

  return jobs;
}

function buildSearchUrl(keyword, page) {
  const params = new URLSearchParams({
    kw: keyword,
    page: String(page),
    sortfield: 'RANK',
    sortorder: '1',
  });
  return `${BASE_URL}?${params}`;
}

function parseIncruitHtml(html, options = {}) {
  const $ = cheerio.load(html);
  const jobs = [];
  const seen = new Set();

  $('a[href*="jobdb_info/jobpost.asp?job="]').each((_, el) => {
    const $link = $(el);
    const href = $link.attr('href') || '';
    const url = toAbsoluteUrl(href);
    const id = extractJobId(url);
    if (!id || seen.has(id)) return;

    const card = getJobCard($link);
    const title = cleanText($link.attr('title') || $link.text() || card.find('.cTitle').text());
    if (!title) return;

    seen.add(id);
    const cardText = cleanText(card.text());
    const meta = extractMeta($, card, title);

    jobs.push(normalizeJob({
      id,
      title,
      company: meta.company,
      location: meta.location,
      experience: meta.experience,
      skills: meta.skills,
      deadline: parseDeadline(meta.deadlineText || cardText),
      url,
      description: cardText || title,
      isRemote: /재택|원격|remote/i.test(`${title} ${cardText}`),
      employmentType: options.forceEmploymentType || meta.employmentType,
    }, 'incruit'));
  });

  return jobs;
}

function getJobCard($link) {
  const normal = $link.closest('ul.c_row[jobno]');
  if (normal.length) return normal;

  const promoted = $link.closest('.cPrdlists_box');
  if (promoted.length) return promoted;

  return $link.closest('li, tr, div').first();
}

function extractMeta($, card, title) {
  const spans = card.find('.cell_mid .cl_md span')
    .map((_, span) => cleanText($(span).text()))
    .get()
    .filter(Boolean);

  const skills = card.find('.cell_mid .cl_btm span')
    .map((_, span) => cleanText($(span).text()).replace(/,$/, ''))
    .get()
    .filter(Boolean);

  const company = cleanText(
    card.find('.cell_first .cpname').first().text() ||
    card.find('.cCpName').first().text() ||
    extractBracketCompany(title)
  );

  const employmentType = spans.find(value => /인턴|정규직|계약직|파견직|프리랜서/i.test(value)) ||
    (/인턴|intern|인턴십|체험형|채용연계형/i.test(title) ? '인턴' : '');

  return {
    company,
    location: spans[0] || '',
    experience: spans.find(value => /신입|경력|무관|인턴/i.test(value)) || spans[1] || '',
    employmentType,
    skills,
    deadlineText: cleanText(card.find('.cell_last, .cUtil').text()),
  };
}

function extractBracketCompany(title) {
  const match = String(title || '').match(/^\[([^\]]+)\]/);
  return match?.[1] || '';
}

function parseDeadline(text) {
  const value = String(text || '');
  if (!value || /상시|채용시/.test(value)) return null;

  const dDay = value.match(/D-(\d+)/i);
  if (dDay) {
    const date = new Date();
    date.setDate(date.getDate() + Number(dDay[1]));
    return formatDate(date);
  }

  const dateMatch = value.match(/~\s*(\d{1,2})\.(\d{1,2})/);
  if (dateMatch) {
    const now = new Date();
    let year = now.getFullYear();
    const month = Number(dateMatch[1]);
    const day = Number(dateMatch[2]);
    let date = new Date(year, month - 1, day, 23, 59, 59);
    if (date.getTime() + 30 * 24 * 60 * 60 * 1000 < now.getTime()) {
      date = new Date(year + 1, month - 1, day, 23, 59, 59);
    }
    return formatDate(date);
  }

  if (/오늘|금일|\d{1,2}시\s*마감/.test(value)) {
    return formatDate(new Date());
  }

  return null;
}

function formatDate(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function toAbsoluteUrl(href) {
  try {
    return new URL(href, 'https://job.incruit.com').toString();
  } catch {
    return href;
  }
}

function extractJobId(url) {
  return String(url || '').match(/[?&]job=(\d+)/)?.[1] || '';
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

module.exports = { crawlIncruit, parseIncruitHtml };
