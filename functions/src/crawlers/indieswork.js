const axios = require('axios');
const cheerio = require('cheerio');
const { normalizeJob, keywordMatches } = require('../normalize');
const { getSearchKeywords, isInternMode } = require('../searchProfile');

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36',
  'Accept-Language': 'ko-KR,ko;q=0.9',
};

async function crawlIndieswork(config = {}) {
  console.log('[인디스워크] 크롤링 시작');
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
      console.log(`[인디스워크] 신입/인턴 카테고리: ${jobs.length}개`);
      await sleep(700);
    } catch (err) {
      console.error('[인디스워크] 신입/인턴 카테고리 오류:', err.message);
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
      console.log(`[인디스워크] "${keyword}": ${jobs.length}개`);
      await sleep(700);
    } catch (err) {
      console.error(`[인디스워크] "${keyword}" 오류:`, err.message);
    }
  }

  console.log(`[인디스워크] 총 수집: ${allJobs.length}개`);
  return allJobs;
}

async function fetchInternCategory(config = {}) {
  return fetchPagedList(
    page => page === 1
      ? 'https://inthiswork.com/archives/category/%ec%8b%a0%ec%9e%85-%ec%9d%b8%ed%84%b4'
      : `https://inthiswork.com/archives/category/%ec%8b%a0%ec%9e%85-%ec%9d%b8%ed%84%b4/page/${page}`,
    {
      maxPages: config.indieswork?.maxPages || 80,
      forceEmploymentType: '인턴',
    }
  );
}

async function fetchKeyword(keyword, config = {}) {
  return fetchPagedList(
    page => page === 1
      ? `https://inthiswork.com/?s=${encodeURIComponent(keyword)}`
      : `https://inthiswork.com/page/${page}?s=${encodeURIComponent(keyword)}`,
    {
      keyword,
      maxPages: config.indieswork?.maxPages || 80,
    }
  );
}

async function fetchPagedList(buildUrl, options = {}) {
  const jobs = [];
  const seen = new Set();
  let emptyPages = 0;

  for (let page = 1; page <= options.maxPages; page++) {
    let res;
    try {
      res = await axios.get(buildUrl(page), { headers: HEADERS, timeout: 20000 });
    } catch (err) {
      if (err.response?.status === 404 && jobs.length > 0) {
        console.log(`[인디스워크] 페이지 ${page}: 마지막 페이지 도달`);
        break;
      }
      throw err;
    }

    const pageJobs = filterByKeyword(
      parseIndiesworkHtml(res.data, { forceEmploymentType: options.forceEmploymentType }),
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

    console.log(`[인디스워크] 페이지 ${page}: ${pageJobs.length}개, 신규 ${added}개`);
    if (pageJobs.length === 0 || added === 0) emptyPages++;
    else emptyPages = 0;
    if (emptyPages >= 2 || pageJobs.length < 5) break;
    await sleep(700);
  }

  return jobs;
}

function parseIndiesworkHtml(html, options = {}) {
  const $ = cheerio.load(html);
  const jobs = [];
  const seen = new Set();

  $('article a[href*="inthiswork.com/archives/"], h2 a[href*="inthiswork.com/archives/"]').each((_, el) => {
    const href = $(el).attr('href') || '';
    const id = href.match(/archives\/(\d+)/)?.[1];
    const text = $(el).text().replace(/\s+/g, ' ').trim();
    if (!id || !text || seen.has(id) || href.includes('/author/') || href.includes('/category/')) return;
    seen.add(id);

    const $article = $(el).closest('article');
    const categories = $article.find('a[href*="/category/"]').map((__, a) => $(a).text().trim()).get();
    const { company, title } = parseTitle(text);
    const experience = extractExperience(categories);
    if (!isLikelyIndiesworkJob({ title, company, categories })) return;

    jobs.push(normalizeJob({
      id,
      title,
      company,
      location: '',
      experience,
      skills: extractSkills(title),
      deadline: null,
      url: href,
      description: title,
      isRemote: /원격|재택|remote/i.test(title),
      employmentType: options.forceEmploymentType || (/인턴|intern|인턴십|체험형|채용연계형/i.test(`${title} ${experience}`) ? '인턴' : '정규직'),
    }, 'indieswork'));
  });

  return jobs;
}

const INDIESWORK_CONTENT_TITLE_PATTERN =
  /(커리어TV|브이로그|v-?log|인터뷰|리뷰|후기|합격|자소서|스펙\s*공개|취업팁|취업\s*노하우|세대결합Talk|올터뷰|직무브이로그|알려주는|알려줌|대공개|취준생|본인등판|라인개발실록|채용의 모든 것|채용전형 준비|채용\s*설명회|직무\s*소개|직무\s*체험|인턴의 하루|인턴들의 이야기|신입행원의 하루|신입사원의 하루|생존기|경험담|업무\s*플로우|작성하는 방법|반드시 알아야|리얼\s*일상|개발자란)/i;
const INDIESWORK_CONTENT_CATEGORY_PATTERN =
  /(커리어TV|인터뷰|브이로그|리뷰|합격|자소서|취업팁|면접후기|취준|직무브이로그)/i;
const INDIESWORK_JOB_SIGNAL_PATTERN =
  /(채용|모집|인턴|intern|신입|전환형|계약직|정규직|공고|담당자|어시스턴트|assistant|manager|MD|AE|AM|HR)/i;
const INDIESWORK_HARD_JOB_SIGNAL_PATTERN =
  /(채용|모집|공고|인재풀|recruit|opening|hiring)/i;

function isLikelyIndiesworkJob({ title, company, categories }) {
  const categoryText = (categories || []).join(' ');
  const text = `${company || ''} ${title || ''} ${categoryText}`.replace(/\s+/g, ' ').trim();
  if (!text) return false;

  const hasContentCategory = INDIESWORK_CONTENT_CATEGORY_PATTERN.test(categoryText);
  const hasContentTitle = INDIESWORK_CONTENT_TITLE_PATTERN.test(text);
  const hasJobSignal = INDIESWORK_JOB_SIGNAL_PATTERN.test(text);
  const hasJobCategory = /채용|신입|인턴|취업정보/i.test(categoryText);
  const hasCompanyLikePrefix = /^\s*\[[^\]]{2,40}\]/.test(title || '');

  if (!hasJobSignal) return false;
  if (!company && !hasCompanyLikePrefix && !INDIESWORK_HARD_JOB_SIGNAL_PATTERN.test(text)) return false;
  if (hasContentCategory && !hasJobCategory) return false;
  if (hasContentTitle && !/^\s*\[.*?(채용|모집|인턴|신입).*?\]/i.test(title || '')) return false;
  return true;
}

function parseTitle(text) {
  const [company, title] = text.split('｜').map(part => part.trim());
  if (company && title) return { company, title };
  return { company: '', title: text };
}

function extractSkills(text) {
  const skills = ['React', 'Vue', 'JavaScript', 'TypeScript', 'Node.js', 'Java', 'Spring', 'Python', 'Kotlin'];
  return skills.filter(skill => new RegExp(skill.replace('.', '\\.'), 'i').test(text));
}

function extractExperience(categories) {
  return categories.find(category => /신입|경력|무관|인턴|intern/i.test(category)) || '';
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

module.exports = { crawlIndieswork, parseIndiesworkHtml };
