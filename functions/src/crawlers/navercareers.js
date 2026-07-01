const axios = require('axios');
const cheerio = require('cheerio');
const { normalizeJob } = require('../normalize');

const LIST_URL = 'https://recruit.navercorp.com/rcrt/list.do';

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36',
  'Accept-Language': 'ko-KR,ko;q=0.9',
  Referer: 'https://recruit.navercorp.com/rcrt/list.do',
};

async function crawlNaverCareers(config = {}) {
  console.log('[NAVER Careers] crawl start');
  const res = await axios.get(LIST_URL, { headers: HEADERS, timeout: 20000 });
  const jobs = parseNaverCareersHtml(res.data);
  console.log(`[NAVER Careers] collected: ${jobs.length}`);
  return jobs.slice(0, config.navercareers?.maxItems || 300);
}

function parseNaverCareersHtml(html) {
  const $ = cheerio.load(html);
  const jobs = [];

  $('.card_item').each((_, el) => {
    const $item = $(el);
    const linkText = cleanText($item.find('.card_link').first().text());
    const title = cleanText($item.find('.card_title').first().text()) || extractBeforeLabel(linkText, '모집 부서');
    const id = extractAnnoId($item.html() || '');
    if (!id || !title) return;

    const department = extractBetween(linkText, '모집 부서', '모집 분야');
    const field = extractBetween(linkText, '모집 분야', '모집 경력');
    const experience = extractBetween(linkText, '모집 경력', '근로 조건');
    const employmentType = extractBetween(linkText, '근로 조건', '모집 기간');
    const period = extractAfter(linkText, '모집 기간');
    const company = extractCompany(title) || cleanText($item.find('.card_module').last().text()) || 'NAVER';
    const description = cleanText(`${title} ${company} ${department} ${field} ${experience} ${employmentType} ${period}`);

    jobs.push(normalizeJob({
      id,
      title,
      company,
      location: '',
      experience,
      skills: [department, field].filter(Boolean),
      deadline: parsePeriodEnd(period),
      url: `https://recruit.navercorp.com/rcrt/view.do?annoId=${id}`,
      description,
      isRemote: /재택|원격|remote/i.test(description),
      employmentType: /인턴|intern/i.test(`${employmentType} ${title}`) ? '인턴' : employmentType,
      sourceName: 'NAVER Careers',
    }, 'navercareers'));
  });

  return jobs;
}

function extractAnnoId(value) {
  return String(value || '').match(/share\('[^']+'\s*,\s*'(\d+)'/)?.[1] || '';
}

function extractCompany(title) {
  const bracket = String(title || '').match(/^\[([^\]]+)\]/)?.[1];
  if (!bracket) return '';
  return bracket.trim();
}

function extractBeforeLabel(text, label) {
  const index = text.indexOf(label);
  return index >= 0 ? text.slice(0, index).trim() : text;
}

function extractBetween(text, startLabel, endLabel) {
  const start = text.indexOf(startLabel);
  if (start < 0) return '';
  const from = start + startLabel.length;
  const end = text.indexOf(endLabel, from);
  return cleanText((end >= 0 ? text.slice(from, end) : text.slice(from)));
}

function extractAfter(text, label) {
  const start = text.indexOf(label);
  return start >= 0 ? cleanText(text.slice(start + label.length)) : '';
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

module.exports = { crawlNaverCareers, parseNaverCareersHtml };
