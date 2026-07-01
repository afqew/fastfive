const axios = require('axios');
const { normalizeJob } = require('../normalize');

const API_URL = 'https://careers.kakao.com/public/api/job-list';

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36',
  'Accept-Language': 'ko-KR,ko;q=0.9',
  Accept: 'application/json, text/plain, */*',
  Referer: 'https://careers.kakao.com/jobs',
};

async function crawlKakaoCareers(config = {}) {
  console.log('[Kakao Careers] crawl start');
  const res = await axios.get(API_URL, {
    headers: HEADERS,
    params: { page: 1, size: config.kakaocareers?.pageSize || 200 },
    timeout: 20000,
  });
  const jobs = parseKakaoRows(res.data?.jobList || []);
  console.log(`[Kakao Careers] collected: ${jobs.length}`);
  return jobs.slice(0, config.kakaocareers?.maxItems || 300);
}

function parseKakaoRows(rows) {
  return (Array.isArray(rows) ? rows : [])
    .filter(row => !row.closeFlag)
    .map(row => {
      const id = row.realId || row.jobOfferId;
      const title = cleanText(row.jobOfferTitle);
      const company = cleanText(row.companyName || 'Kakao');
      const location = cleanText(row.locationName);
      const employeeType = cleanText(row.employeeTypeName);
      const jobType = cleanText(row.jobTypeName || row.jobPartName);
      const description = cleanText([
        title,
        company,
        location,
        employeeType,
        jobType,
        stripHtml(row.introduction),
        stripHtml(row.workContentDesc),
        stripHtml(row.qualification),
      ].join(' '));

      if (!id || !title) return null;

      return normalizeJob({
        id,
        title,
        company,
        location,
        experience: /신입|인턴|intern/i.test(`${title} ${employeeType}`) ? '신입' : '경력',
        skills: [jobType].filter(Boolean),
        deadline: parseDate(row.endDate || row.resumeSubmissionEndDatetime),
        url: `https://careers.kakao.com/jobs/${id}`,
        description,
        isRemote: /재택|원격|remote/i.test(description),
        employmentType: /인턴|intern/i.test(`${employeeType} ${title}`) ? '인턴' : employeeType,
        sourceName: 'Kakao Careers',
      }, 'kakaocareers');
    })
    .filter(Boolean);
}

function parseDate(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function stripHtml(value) {
  return String(value || '').replace(/<[^>]+>/g, ' ');
}

function cleanText(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

module.exports = { crawlKakaoCareers, parseKakaoRows };
