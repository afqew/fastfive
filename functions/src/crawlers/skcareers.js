const axios = require('axios');
const { normalizeJob } = require('../normalize');

const API_URL = 'https://www.skcareers.com/Recruit/GetRecruitList';

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36',
  'Accept-Language': 'ko-KR,ko;q=0.9',
  Accept: 'application/json, text/javascript, */*; q=0.01',
  'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
  'X-Requested-With': 'XMLHttpRequest',
  Origin: 'https://www.skcareers.com',
  Referer: 'https://www.skcareers.com/Recruit',
};

async function crawlSkCareers(config = {}) {
  console.log('[SK Careers] crawl start');
  const res = await axios.post(API_URL, new URLSearchParams({
    sort: '2',
    searchText: '',
    corpCode: '',
    jobRole: '',
    recruitType: '',
    workingType: '',
    workingRegion: '',
  }).toString(), { headers: HEADERS, timeout: 20000 });

  const jobs = parseSkRows(res.data?.list || []);
  console.log(`[SK Careers] collected: ${jobs.length}`);
  return jobs.slice(0, config.skcareers?.maxItems || 500);
}

function parseSkRows(rows) {
  return (Array.isArray(rows) ? rows : []).map(row => {
    const id = row.noticeID || row.jobNoticeNo;
    const title = cleanText(row.title);
    const company = cleanText(row.corpName);
    const recruitType = mapRecruitType(row.recruitType);
    const workingType = mapWorkingType(row.workingType);
    const description = cleanText(`${title} ${company} ${row.jobRole || ''} ${recruitType} ${workingType} ${row.workingArea || ''}`);

    if (!id || !title) return null;

    return normalizeJob({
      id,
      title,
      company,
      location: mapLocation(row.workingArea),
      experience: recruitType,
      skills: splitSkills(row.jobRole).slice(0, 6),
      deadline: parseEnglishDate(row.end),
      url: `https://www.skcareers.com/Recruit/Detail/${id}`,
      description,
      isRemote: /재택|원격|remote/i.test(description),
      employmentType: /인턴|intern/i.test(`${recruitType} ${workingType} ${title}`) ? '인턴' : workingType,
      sourceName: 'SK Careers',
    }, 'skcareers');
  }).filter(Boolean);
}

function mapRecruitType(value) {
  const text = cleanText(value);
  if (/new|신입/i.test(text)) return '신입';
  if (/experienced|경력/i.test(text)) return '경력';
  if (/intern|인턴/i.test(text)) return '인턴';
  if (/irrelevant/i.test(text)) return '신입/경력';
  return text;
}

function mapWorkingType(value) {
  const text = cleanText(value);
  if (/permanent/i.test(text)) return '정규직';
  if (/contract/i.test(text)) return '계약직';
  if (/intern/i.test(text)) return '인턴';
  return text;
}

function mapLocation(value) {
  const text = cleanText(value);
  return text
    .replace(/Seoul/gi, '서울')
    .replace(/Gyeonggi\/Incheon/gi, '경기/인천')
    .replace(/Busan/gi, '부산')
    .replace(/Daejeon/gi, '대전')
    .replace(/Daegu/gi, '대구')
    .replace(/Ulsan/gi, '울산');
}

function splitSkills(value) {
  return String(value || '')
    .split(/[•,/]/)
    .map(cleanText)
    .filter(Boolean);
}

function parseEnglishDate(value) {
  const clean = String(value || '').replace(/\([^)]*\)/g, '').trim();
  if (!clean) return null;
  const date = new Date(clean);
  if (Number.isNaN(date.getTime())) return null;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function cleanText(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

module.exports = { crawlSkCareers, parseSkRows };
