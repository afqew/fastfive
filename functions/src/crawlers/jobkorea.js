const axios = require('axios');
const { normalizeJob, keywordMatches } = require('../normalize');
const { getSearchKeywords } = require('../searchProfile');

const BASE_URL = 'https://www.jobkorea.co.kr/Search/';

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36',
  'Accept-Language': 'ko-KR,ko;q=0.9',
};

async function crawlJobkorea(config = {}) {
  console.log('[잡코리아] 크롤링 시작');
  const keywords = getKeywords(config);
  const allJobs = [];
  const seen = new Set();

  for (const keyword of keywords) {
    try {
      const jobs = await fetchKeyword(keyword, config);
      for (const job of jobs) {
        if (!seen.has(job.url)) {
          seen.add(job.url);
          allJobs.push(job);
        }
      }
      console.log(`[잡코리아] "${keyword}": ${jobs.length}개`);
      await sleep(700);
    } catch (err) {
      console.error(`[잡코리아] "${keyword}" 오류:`, err.message);
    }
  }

  console.log(`[잡코리아] 총 수집: ${allJobs.length}개`);
  return allJobs;
}

async function fetchKeyword(keyword, config = {}) {
  const maxPages = config.jobkorea?.maxPages || 80;
  const jobs = [];
  const seen = new Set();
  let emptyPages = 0;

  for (let page = 1; page <= maxPages; page++) {
    const params = new URLSearchParams({
      stext: keyword,
      tabType: 'recruit',
      Page_No: String(page),
    });
    const res = await axios.get(`${BASE_URL}?${params}`, { headers: HEADERS, timeout: 15000 });
    const pageJobs = filterByKeyword(parseJobkoreaHtml(res.data), keyword);
    let added = 0;

    for (const job of pageJobs) {
      if (!seen.has(job.id)) {
        seen.add(job.id);
        jobs.push(job);
        added++;
      }
    }

    console.log(`[잡코리아] "${keyword}" 페이지 ${page}: ${pageJobs.length}개, 신규 ${added}개`);
    if (pageJobs.length === 0 || added === 0) emptyPages++;
    else emptyPages = 0;
    if (emptyPages >= 2 || pageJobs.length < 5) break;
    await sleep(500);
  }

  return jobs;
}

function parseJobkoreaHtml(html) {
  const cheerio = require('cheerio');
  const $ = cheerio.load(html);
  const grouped = new Map();

  $('a[href*="/Recruit/GI_Read/"]').each((_, el) => {
    const href = $(el).attr('href') || '';
    const text = $(el).text().replace(/\s+/g, ' ').trim();
    const url = href.startsWith('http') ? href : `https://www.jobkorea.co.kr${href}`;
    if (!grouped.has(url)) grouped.set(url, { texts: [], cardText: '' });
    const item = grouped.get(url);
    if (text && !item.texts.includes(text)) item.texts.push(text);
    const cardText = $(el).closest('div[class*="rounded-2xl"], div[class*="flex w-full"]').text().replace(/\s+/g, ' ').trim();
    if (cardText.length > item.cardText.length) item.cardText = cardText;
  });

  const jobs = [];
  for (const [url, item] of grouped.entries()) {
    const id = url.match(/GI_Read\/(\d+)/)?.[1];
    const { texts, cardText } = item;
    const title = pickTitle(texts);
    const company = pickCompany(texts, title);
    if (!id || !title) continue;

    const combinedText = `${title} ${cardText}`;

    jobs.push(normalizeJob({
      id,
      title,
      company,
      location: extractLocation(cardText, title, company),
      experience: extractExperience(cardText),
      skills: extractSkills(`${title} ${cardText}`),
      deadline: null,
      url,
      description: cardText || title,
      isRemote: /원격|재택|remote/i.test(title),
      employmentType: /인턴|intern|인턴십|체험형|채용연계형/i.test(combinedText)
        ? '인턴'
        : /계약|프리랜서/.test(combinedText) ? '계약직' : '정규직',
    }, 'jobkorea'));
  }

  return jobs;
}

function pickTitle(texts) {
  return texts
    .filter(text => !looksLikeCompany(text))
    .sort((a, b) => b.length - a.length)[0] || texts[0] || '';
}

function pickCompany(texts, title) {
  return texts.find(text => text !== title && looksLikeCompany(text)) ||
    texts.find(text => text !== title) ||
    '';
}

function looksLikeCompany(text) {
  return /㈜|\(주\)|주식회사|유한회사|Inc\.?|Co\.?|그룹|컴퍼니|랩스|테크|솔루션/i.test(text) && text.length < 40;
}

function extractSkills(text) {
  const skills = ['React', 'Vue', 'JavaScript', 'TypeScript', 'Node.js', 'Java', 'Spring', 'Python', 'Kotlin'];
  return skills.filter(skill => new RegExp(skill.replace('.', '\\.'), 'i').test(text));
}

function extractLocation(text, title, company) {
  const compact = String(text || '').replace(/\s+/g, ' ').trim();
  const start = compact.indexOf(company);
  const afterCompany = start >= 0 ? compact.slice(start + company.length) : compact;
  const locationMatch = afterCompany.match(/(서울|경기|인천|부산|대구|대전|광주|울산|세종|강원|충북|충남|전북|전남|경북|경남|제주)\s*[가-힣]{1,8}?(?:시|군|구)/);
  if (locationMatch) return locationMatch[0].trim();

  const titleStart = compact.indexOf(title);
  const afterTitle = titleStart >= 0 ? compact.slice(titleStart + title.length) : compact;
  const fallback = afterTitle.match(/(서울|경기|인천|부산|대구|대전|광주|울산|세종|강원|충북|충남|전북|전남|경북|경남|제주)/);
  return fallback?.[0] || '';
}

function extractExperience(text) {
  const compact = String(text || '').replace(/\s+/g, '');
  const match = compact.match(/경력무관|신입|경력\d+년[↑이상]*/);
  if (!match) return '';
  return match[0].replace('↑', ' 이상');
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

module.exports = { crawlJobkorea, parseJobkoreaHtml };
