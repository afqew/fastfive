const axios = require('axios');
const { normalizeJob } = require('../normalize');

const API_URL = 'https://recruit.cj.net/recruit/ko/recruit/recruit/searchNewGonggoList.fo';

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36',
  'Accept-Language': 'ko-KR,ko;q=0.9',
  Accept: 'application/json, text/javascript, */*; q=0.01',
  'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
  'X-Requested-With': 'XMLHttpRequest',
  Origin: 'https://recruit.cj.net',
  Referer: 'https://recruit.cj.net/recruit/ko/recruit/recruit/list.fo',
};

async function crawlCj(config = {}) {
  console.log('[CJ Careers] crawl start');
  const res = await axios.post(API_URL, new URLSearchParams({
    pageVal: '1',
    pageIndex: String(config.cj?.pageSize || 500),
    orderDesc: '1',
    sch_title: '',
    arrGubun: '',
    arrRecBu: '',
    arrRecJob: '',
    arrRecArea: '',
    schArea: 'N',
  }).toString(), { headers: HEADERS, timeout: 20000 });

  const jobs = parseCjRows(res.data?.ds_newRecruitList || []);
  console.log(`[CJ Careers] collected: ${jobs.length}`);
  return jobs.slice(0, config.cj?.maxItems || 500);
}

function parseCjRows(rows) {
  return (Array.isArray(rows) ? rows : []).map(row => {
    const id = cleanText(row.zz_jo_num || row.many_lng_zz_jo_num);
    const title = cleanText(row.many_lng_zz_title || row.zz_title);
    const company = cleanText(row.compnm);
    const experience = mapCjRecruitType(row.zz_target_1);
    const job = cleanText(row.job_cd_nm || row.job_family_new);
    const description = cleanText(`${title} ${company} ${experience} ${job} ${row.location_cd_nm || ''}`);

    if (!id || !title) return null;

    return normalizeJob({
      id,
      title,
      company,
      location: cleanText(row.location_cd_nm),
      experience,
      skills: [job].filter(Boolean),
      deadline: normalizeDate(row.zz_end_dt_str) || normalizeEpoch(row.zz_end_dt),
      url: buildCjUrl(row, id),
      description,
      isRemote: /재택|원격|remote/i.test(description),
      employmentType: /인턴|intern/i.test(`${experience} ${title}`) ? '인턴' : experience,
      sourceName: 'CJ Careers',
    }, 'cj');
  }).filter(Boolean);
}

function buildCjUrl(row, id) {
  if (row.zz_mthr_yn === 'Y') {
    return `https://recruit.cj.net/recruit/ko/recruit/recruit/detail.fo?zz_jo_num=${encodeURIComponent(id)}`;
  }
  return `https://recruit.cj.net/recruit/ko/recruit/recruit/bestDetail.fo?direct=N&zz_jo_num=${encodeURIComponent(id)}`;
}

function mapCjRecruitType(value) {
  if (value === 'A') return '신입';
  if (value === 'B') return '경력';
  if (value === 'C') return '인턴';
  if (value === 'K' || value === 'Z') return '기타';
  return cleanText(value);
}

function normalizeEpoch(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return null;
  const date = new Date(number);
  if (Number.isNaN(date.getTime())) return null;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function normalizeDate(value) {
  if (!value) return null;
  const match = String(value).match(/(20\d{2})[.-](\d{1,2})[.-](\d{1,2})/);
  if (!match) return null;
  return `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`;
}

function cleanText(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

module.exports = { crawlCj, parseCjRows };
