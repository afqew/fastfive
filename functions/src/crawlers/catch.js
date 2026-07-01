const axios = require('axios');
const cheerio = require('cheerio');
const { normalizeJob, keywordMatches } = require('../normalize');
const { getSearchKeywords, isInternMode } = require('../searchProfile');

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36',
  'Accept-Language': 'ko-KR,ko;q=0.9',
};

const API_URL = 'https://www.catch.co.kr/api/v1.0/recruit/information/getRecruitList';

async function crawlCatch(config = {}) {
  console.log('[캐치] 크롤링 시작');
  const internMode = isInternMode(config);
  const keywords = getKeywords(config);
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
      console.log(`[캐치] 인턴 분류: ${jobs.length}개`);
      await sleep(700);
    } catch (err) {
      console.error('[캐치] 인턴 분류 오류:', err.message);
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
      console.log(`[캐치] "${keyword}": ${jobs.length}개`);
      await sleep(700);
    } catch (err) {
      console.error(`[캐치] "${keyword}" 오류:`, err.message);
    }
  }

  console.log(`[캐치] 총 수집: ${allJobs.length}개`);
  return allJobs;
}

async function fetchInternCategory(config = {}) {
  const pageSize = config.catch?.pageSize || 50;
  const maxPages = config.catch?.maxPages || 50;
  const jobs = [];
  const seen = new Set();

  for (let page = 1; page <= maxPages; page++) {
    const res = await axios.get(API_URL, {
      headers: {
        ...HEADERS,
        Accept: 'application/json',
        Referer: 'https://www.catch.co.kr/NCS/RecruitSearch?theme=99',
      },
      params: {
        Career: '4',
        WorkPosition: '4',
        curpage: page,
        pageSize,
        sort: 0,
      },
      timeout: 15000,
    });

    const rows = Array.isArray(res.data?.recruitData) ? res.data.recruitData : [];
    const pageJobs = parseCatchRows(rows);
    let added = 0;
    for (const job of pageJobs) {
      if (!seen.has(job.id)) {
        seen.add(job.id);
        jobs.push(job);
        added++;
      }
    }

    const total = Number(res.data?.intTotalRecordCount || 0);
    console.log(`[캐치] 인턴 분류 페이지 ${page}: ${pageJobs.length}개, 신규 ${added}개`);
    if (pageJobs.length === 0 || added === 0) break;
    if (total && page * pageSize >= total) break;
    await sleep(500);
  }

  return jobs;
}

async function fetchKeyword(keyword, config = {}) {
  const maxPages = Math.min(config.catch?.maxPages || 50, 20);
  const jobs = [];
  const seen = new Set();
  let emptyPages = 0;

  for (let page = 1; page <= maxPages; page++) {
    const params = new URLSearchParams({ keyword, curPage: String(page) });
    const url = `https://www.catch.co.kr/NCS/RecruitSearch?${params}`;
    const res = await axios.get(url, { headers: HEADERS, timeout: 15000 });
    const pageJobs = filterByKeyword(parseCatchHtml(res.data), keyword);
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
    if (emptyPages >= 2 || pageJobs.length < 5) break;
    await sleep(500);
  }

  return jobs;
}

function parseCatchRows(rows) {
  return rows.map(row => {
    const title = cleanText(row.RecruitTitle);
    const company = cleanText(row.CompName);
    const description = cleanText([
      title,
      row.GubunCode,
      row.CareerGubunCode,
      row.NewbieText,
      row.ExperienceText,
      row.Depth,
      row.AssignedTaskNameListString,
    ].filter(Boolean).join(' '));

    return normalizeJob({
      id: row.RecruitID,
      title,
      company,
      location: cleanText(row.WorkArea),
      experience: cleanText(row.CareerGubunCode || row.NewbieText || row.ExperienceText || ''),
      skills: extractSkillsFromApiRow(row),
      deadline: parseDate(row.ApplyEndDatetime),
      url: `https://www.catch.co.kr/NCS/RecruitInfoDetails/${row.RecruitID}`,
      description,
      isRemote: /재택|원격|remote/i.test(`${title} ${row.WorkArea || ''} ${description}`),
      employmentType: cleanText(row.GubunCode) || (/인턴|intern|인턴십|체험형|채용연계형/i.test(description) ? '인턴' : ''),
    }, 'catch');
  }).filter(job => job.id && job.title);
}

function parseCatchHtml(html) {
  const $ = cheerio.load(html);
  const jobs = [];
  const seen = new Set();

  $('a[href*="/NCS/RecruitInfoDetails/"], a[href*="returnUrl=%2FNCS%2FRecruitInfoDetails%2F"], a[href*="returnUrl=/NCS/RecruitInfoDetails/"]').each((_, el) => {
    const href = $(el).attr('href') || '';
    const id = extractCatchId(href);
    const text = $(el).text().replace(/\s+/g, ' ').trim();
    if (!id || !text || seen.has(id)) return;
    seen.add(id);

    const cleaned = text.replace(/^[^\w가-힣\[]+\s*/, '').trim();
    const { company, title } = parseBracketTitle(cleaned);

    jobs.push(normalizeJob({
      id,
      title,
      company,
      location: '',
      experience: extractExperience(cleaned),
      skills: [],
      deadline: null,
      url: `https://www.catch.co.kr/NCS/RecruitInfoDetails/${id}`,
      description: cleaned,
      isRemote: /원격|재택|remote/i.test(cleaned),
      employmentType: /인턴/.test(cleaned) ? '인턴' : /계약/.test(cleaned) ? '계약직' : '정규직',
    }, 'catch'));
  });

  return jobs;
}

function extractCatchId(href) {
  const direct = String(href || '').match(/RecruitInfoDetails\/(\d+)/);
  if (direct) return direct[1];

  try {
    const url = new URL(href, 'https://www.catch.co.kr');
    const returnUrl = url.searchParams.get('returnUrl') || '';
    return decodeURIComponent(returnUrl).match(/RecruitInfoDetails\/(\d+)/)?.[1] || '';
  } catch {
    return '';
  }
}

function parseBracketTitle(text) {
  const match = text.match(/^\[([^\]]+)\]\s*(.+)$/);
  if (match) return { company: match[1].trim(), title: match[2].trim() };
  return { company: '', title: text };
}

function extractSkillsFromApiRow(row) {
  const text = cleanText(`${row.Depth || ''},${row.AssignedTaskNameListString || ''}`);
  return text
    .split(/[,/]/)
    .map(item => cleanText(item))
    .filter(Boolean)
    .slice(0, 6);
}

function extractExperience(text) {
  const match = String(text || '').match(/경력\s*무관|경력무관|신입\s*[\/·,+&및-]\s*경력|경력\s*[\/·,+&및-]\s*신입|신입\s*및\s*경력|\d+\s*[~-]\s*\d+\s*년|\d+\s*년\s*(이상|이하|차 이상|부터|\+)|신입|인턴|intern/i);
  return match ? match[0] : '';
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

module.exports = { crawlCatch, parseCatchHtml };
