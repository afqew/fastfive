const axios = require('axios');
const cheerio = require('cheerio');
const { normalizeJob } = require('../normalize');

const LIST_URL = 'https://recruit.lotte.co.kr/apply/announcement/list';

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36',
  'Accept-Language': 'ko-KR,ko;q=0.9',
  Referer: 'https://recruit.lotte.co.kr/apply/announcement/list',
};

async function crawlLotte(config = {}) {
  console.log('[Lotte Careers] crawl start');
  const res = await axios.get(LIST_URL, { headers: HEADERS, timeout: 20000 });
  const jobs = parseLotteHtml(res.data);
  console.log(`[Lotte Careers] collected: ${jobs.length}`);
  return jobs.slice(0, config.lotte?.maxItems || 300);
}

function parseLotteHtml(html) {
  const $ = cheerio.load(html);
  const jobs = [];

  $('.job-card-list li').each((_, el) => {
    const $item = $(el);
    const href = $item.find('a[href*="/apply/announcement/detail/"]').first().attr('href') || '';
    const id = href.match(/detail\/(\d+)/)?.[1];
    const title = cleanText($item.find('.card-tit').first().text() || $item.find('a.line-clamp').first().text());
    const company = cleanText($item.find('.cmp-name').first().text());
    const type = cleanText($item.find('.ico-bage-anncmtype').first().text());
    const period = cleanText($item.find('.date').first().text());
    const description = cleanText(`${title} ${company} ${type} ${period}`);

    if (!id || !title) return;

    jobs.push(normalizeJob({
      id,
      title,
      company,
      location: '',
      experience: type,
      skills: [],
      deadline: parsePeriodEnd(period),
      url: `https://recruit.lotte.co.kr/apply/announcement/detail/${id}`,
      description,
      isRemote: /재택|원격|remote/i.test(description),
      employmentType: /인턴|intern/i.test(`${type} ${title}`) ? '인턴' : type,
      sourceName: 'Lotte Careers',
    }, 'lotte'));
  });

  return jobs;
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

module.exports = { crawlLotte, parseLotteHtml };
