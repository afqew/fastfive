const axios = require('axios');
const { normalizeJob } = require('../normalize');

const API_URL = 'https://api.careers.lg.com/rmk/job/retrieveJobNoticesList';

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36',
  'Accept-Language': 'ko-KR,ko;q=0.9',
  'Content-Type': 'application/json',
  Origin: 'https://careers.lg.com',
  Referer: 'https://careers.lg.com/apply',
};

async function crawlLgCareers(config = {}) {
  console.log('[LG Careers] 크롤링 시작');
  const res = await axios.post(
    API_URL,
    {
      lnbSearch: '',
      hashTagText: '',
      recDate: 'POST_START_DATE',
      order: 'DESC',
      careerList: [],
      companyCodeList: [],
      desireLocList: [],
      jobGroupList: [],
    },
    { headers: HEADERS, timeout: 20000 }
  );

  const rows = Array.isArray(res.data?.data?.jobNoticeList) ? res.data.data.jobNoticeList : [];
  const jobs = rows.map(parseLgRow).filter(Boolean);
  console.log(`[LG Careers] 총 수집: ${jobs.length}개`);
  return jobs.slice(0, config.lgcareers?.maxItems || 500);
}

function parseLgRow(row) {
  const id = row.jobNoticeId;
  const title = cleanText(row.jobNoticeName);
  if (!id || !title) return null;

  const company = cleanText(row.companyName);
  const career = cleanText(row.careerTypeName);
  const jobGroup = cleanText([row.jobGroupName, row.jobGroupName2].filter(Boolean).join(' '));
  const hashtag = cleanText(row.hashtagText);
  const description = cleanText([title, company, career, jobGroup, hashtag].filter(Boolean).join(' '));

  return normalizeJob({
    id,
    title,
    company,
    location: '',
    experience: career,
    skills: [jobGroup, ...hashtag.split(/[#,/]/)].map(cleanText).filter(Boolean).slice(0, 6),
    deadline: parseLgDeadline(row.recEndDateTime),
    url: `https://careers.lg.com/apply/detail/${id}`,
    description,
    isRemote: /원격|재택|remote/i.test(description),
    employmentType: /인턴|intern|인턴십|채용연계형|체험형/i.test(description) ? '인턴' : career,
    sourceName: 'LG Careers',
  }, 'lgcareers');
}

function parseLgDeadline(value) {
  const match = String(value || '').match(/(20\d{2})\.(\d{1,2})\.(\d{1,2})/);
  if (!match) return null;
  return `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`;
}

function cleanText(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

module.exports = { crawlLgCareers, parseLgRow };
