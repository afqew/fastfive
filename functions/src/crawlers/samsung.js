const axios = require('axios');
const cheerio = require('cheerio');
const { normalizeJob } = require('../normalize');

const LIST_URL = 'https://www.samsungcareers.com/hr/list.data';

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36',
  'Accept-Language': 'ko-KR,ko;q=0.9',
  Referer: 'https://www.samsungcareers.com/hr/',
  Origin: 'https://www.samsungcareers.com',
};

async function crawlSamsung(config = {}) {
  console.log('[삼성커리어스] 크롤링 시작');
  const maxPages = config.samsung?.maxPages || 10;
  const jobs = [];
  const seen = new Set();

  for (let page = 1; page <= maxPages; page++) {
    const res = await axios.post(
      LIST_URL,
      new URLSearchParams({
        currentPageNo: String(page),
        intNo: '0',
        strVal: '',
        strTxt: '',
        strKey: '',
        strOrderBy: '',
        strEntity: '',
      }).toString(),
      {
        headers: {
          ...HEADERS,
          'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8',
        },
        timeout: 20000,
      }
    );

    const pageJobs = parseSamsungListHtml(res.data);
    let added = 0;
    for (const job of pageJobs) {
      if (!seen.has(job.id)) {
        seen.add(job.id);
        jobs.push(job);
        added++;
      }
    }

    const totalPages = getSamsungTotalPages(res.data);
    console.log(`[삼성커리어스] 페이지 ${page}: ${pageJobs.length}개, 신규 ${added}개`);
    if (pageJobs.length === 0 || added === 0 || (totalPages && page >= totalPages)) break;
    await sleep(500);
  }

  console.log(`[삼성커리어스] 총 수집: ${jobs.length}개`);
  return jobs;
}

function parseSamsungListHtml(html) {
  const $ = cheerio.load(html);
  const jobs = [];

  $('li').each((_, el) => {
    const $item = $(el);
    const rawId = $item.find('.btnShare').attr('data-value') || $item.find('a[data-value]').attr('data-value') || '';
    const id = cleanText(rawId).replace(/[^\d]/g, '');
    const company = cleanText($item.find('.company').first().text());
    const title = cleanText($item.find('.title').first().text());
    const info = $item.find('.info span').map((__, span) => cleanText($(span).text())).get();
    const experience = info[0] || '';
    const period = info.find(text => /20\d{2}/.test(text)) || '';
    const deadline = parsePeriodEnd(period);
    const flags = $item.find('.flag.grey').map((__, flag) => cleanText($(flag).text())).get();

    if (!id || !title) return;

    const description = cleanText([title, company, experience, period, ...flags].join(' '));

    jobs.push(normalizeJob({
      id,
      title,
      company,
      location: '',
      experience,
      skills: flags.slice(0, 6),
      deadline,
      url: `https://www.samsungcareers.com/hr/?no=${id}`,
      description,
      isRemote: /원격|재택|remote/i.test(description),
      employmentType: /인턴|intern|인턴십|채용연계형|체험형/i.test(description) ? '인턴' : experience,
      sourceName: '삼성커리어스',
    }, 'samsung'));
  });

  return jobs;
}

function getSamsungTotalPages(html) {
  const $ = cheerio.load(html);
  const value = Number($('.divCnt').first().attr('data-max'));
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function parsePeriodEnd(period) {
  const matches = String(period || '').match(/20\d{2}\.\d{1,2}\.\d{1,2}/g);
  const end = matches && matches[matches.length - 1];
  if (!end) return null;
  const [year, month, day] = end.split('.').map(Number);
  if (!year || !month || !day) return null;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function cleanText(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

module.exports = { crawlSamsung, parseSamsungListHtml };
