/**
 * 로컬 실행용 크롤러
 * Cloud Functions에서 IP 차단되는 사이트(네이버 등) 처리
 * 실행: node crawl.js
 * 스케줄: Windows 작업 스케줄러로 매일 09:00 KST 실행
 */

const path = require('path');
const { initializeApp, cert } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const serviceAccount = require('./serviceAccountKey.json');

initializeApp({
  credential: cert(serviceAccount),
  projectId: 'gujik-944ad',
});

const db = getFirestore();

const config = require('../functions/src/config');
const { crawlWanted } = require('../functions/src/crawlers/wanted');
const { crawlSaramin } = require('../functions/src/crawlers/saramin');
const { crawlNaver } = require('../functions/src/crawlers/naver');
const { crawlRocketpunch } = require('../functions/src/crawlers/rocketpunch');
const { crawlJobkorea } = require('../functions/src/crawlers/jobkorea');
const { crawlLinkareer } = require('../functions/src/crawlers/linkareer');
const { crawlCatch } = require('../functions/src/crawlers/catch');
const { crawlIndieswork } = require('../functions/src/crawlers/indieswork');
const { crawlIncruit } = require('../functions/src/crawlers/incruit');
const { crawlSuperookie } = require('../functions/src/crawlers/superookie');
const { crawlRemember } = require('../functions/src/crawlers/remember');
const { crawlJasoseol } = require('../functions/src/crawlers/jasoseol');
const { crawlSamsung } = require('../functions/src/crawlers/samsung');
const { crawlLgCareers } = require('../functions/src/crawlers/lgcareers');
const { crawlLotte } = require('../functions/src/crawlers/lotte');
const { crawlNaverCareers } = require('../functions/src/crawlers/navercareers');
const { crawlKakaoCareers } = require('../functions/src/crawlers/kakaocareers');
const { crawlToss } = require('../functions/src/crawlers/toss');
const { crawlCj } = require('../functions/src/crawlers/cj');
const { crawlSkCareers } = require('../functions/src/crawlers/skcareers');
const { crawlGroupby } = require('../functions/src/crawlers/groupby');
const {
  matchesFilter,
  getDedupKey,
  getConservativeDedupKey,
  buildKnownCompaniesForDedup,
  areDedupDeadlinesCompatible,
  mergeJobGroup,
  isActiveJob,
} = require('../functions/src/normalize');
const { rebuildDuplicateGroups } = require('../functions/src/grouping');

async function main() {
  console.log('=== 로컬 크롤러 시작 ===', new Date().toLocaleString('ko-KR'));

  try {
    const runtimeConfig = await loadRuntimeConfig();
    const { allJobs, sourceCounts } = await crawlEnabledSources(runtimeConfig);
    console.log('\n수집 결과:', JSON.stringify(sourceCounts, null, 2));

    const filteredJobs = allJobs.filter(job => matchesFilter(job, runtimeConfig.filters));
    console.log(`필터 후: ${filteredJobs.length}개`);

    if (filteredJobs.length === 0) {
      console.log('저장할 공고 없음');
      process.exit(0);
    }

    // 중복 제거
    const existingJobs = await getExistingJobs();
    const newJobs = getNewUniqueJobs(filteredJobs, existingJobs);
    console.log(`신규 공고: ${newJobs.length}개 (기존 ${existingJobs.length}개 비교)`);

    await saveJobs(newJobs);
    await rebuildDuplicateGroups(db, { isActiveJob });
    await saveCrawlLog({ source: 'local-crawler', total: allJobs.length, filtered: filteredJobs.length, saved: newJobs.length, sources: sourceCounts });

    console.log('\n=== 로컬 크롤러 완료 ===');
    process.exit(0);
  } catch (err) {
    console.error('크롤러 실패:', err);
    process.exit(1);
  }
}

async function loadRuntimeConfig() {
  try {
    const snap = await db.collection('settings').doc('default').get();
    if (!snap.exists) return config;
    const settings = snap.data() || {};
    return {
      ...config,
      sources: cleanList(settings.sources, config.sources),
      filters: {
        ...config.filters,
        jobKeywords: cleanList(settings.jobKeywords, config.filters.jobKeywords),
        locations: cleanList(settings.locations, config.filters.locations),
        employmentTypes: cleanList(settings.employmentTypes, config.filters.employmentTypes),
        careerTypes: cleanList(settings.careerTypes, config.filters.careerTypes),
        requiredSkills: cleanList(settings.requiredSkills, config.filters.requiredSkills),
        includeRemote: typeof settings.includeRemote === 'boolean' ? settings.includeRemote : config.filters.includeRemote,
        minYears: toNumber(settings.minYears, config.filters.minYears),
        maxYears: toNumber(settings.maxYears, config.filters.maxYears),
      },
      naver: {
        ...config.naver,
        urls: cleanList(settings.naverUrls, config.naver?.urls || []),
        maxPages: toNumber(settings.naverMaxPages, config.naver?.maxPages || 5),
        includeClosed: typeof settings.includeClosed === 'boolean' ? settings.includeClosed : !!config.naver?.includeClosed,
      },
    };
  } catch (err) {
    console.error('설정 로딩 실패, 기본 설정 사용:', err.message);
    return config;
  }
}

async function crawlEnabledSources(runtimeConfig) {
  const enabled = new Set(runtimeConfig.sources || config.sources || []);
  const crawlers = {
    wanted: () => crawlWanted(runtimeConfig),
    saramin: () => crawlSaramin(runtimeConfig),
    naver: () => crawlNaver(runtimeConfig),
    rocketpunch: () => crawlRocketpunch(runtimeConfig),
    jobkorea: () => crawlJobkorea(runtimeConfig),
    linkareer: () => crawlLinkareer(runtimeConfig),
    catch: () => crawlCatch(runtimeConfig),
    superookie: () => crawlSuperookie(runtimeConfig),
    indieswork: () => crawlIndieswork(runtimeConfig),
    incruit: () => crawlIncruit(runtimeConfig),
    remember: () => crawlRemember(runtimeConfig),
    jasoseol: () => crawlJasoseol(runtimeConfig),
    samsung: () => crawlSamsung(runtimeConfig),
    lgcareers: () => crawlLgCareers(runtimeConfig),
    lotte: () => crawlLotte(runtimeConfig),
    navercareers: () => crawlNaverCareers(runtimeConfig),
    kakaocareers: () => crawlKakaoCareers(runtimeConfig),
    toss: () => crawlToss(runtimeConfig),
    cj: () => crawlCj(runtimeConfig),
    skcareers: () => crawlSkCareers(runtimeConfig),
    groupby: () => crawlGroupby(runtimeConfig),
  };

  const entries = Object.entries(crawlers).filter(([source]) => enabled.has(source));
  const settled = await Promise.allSettled(entries.map(([, crawler]) => crawler()));
  const allJobs = [];
  const sourceCounts = {};

  settled.forEach((result, index) => {
    const source = entries[index][0];
    if (result.status === 'fulfilled') {
      sourceCounts[source] = result.value.length;
      allJobs.push(...result.value);
    } else {
      sourceCounts[source] = 0;
      console.error(`[${source}] 실패:`, result.reason?.message || result.reason);
    }
  });

  return { allJobs, sourceCounts };
}

async function getExistingJobs() {
  const snap = await db.collection('jobs')
    .select('id', 'title', 'company', 'deadline', 'url', 'source')
    .get();

  return snap.docs.map(doc => ({
    _docId: doc.id,
    id: doc.get('id') || doc.id,
    ...doc.data(),
  }));
}

function getNewUniqueJobs(jobs, existingJobs) {
  const existingIds = new Set(existingJobs.map(job => job.id || job._docId));
  const existingTagged = existingJobs.map(job => ({ ...job, _isExisting: true }));
  const incomingTagged = jobs
    .filter(job => !existingIds.has(job.id))
    .map(job => ({ ...job, _isExisting: false }));

  return buildDedupGroups([...existingTagged, ...incomingTagged])
    .filter(group => group.some(job => !job._isExisting) && !group.some(job => job._isExisting))
    .map(group => stripRuntimeFields(mergeJobGroup(group)))
    .filter(Boolean);
}

function buildDedupGroups(jobs) {
  const items = (jobs || []).filter(Boolean);
  const parents = items.map((_, index) => index);
  const knownCompanies = buildKnownCompaniesForDedup(items);

  const find = index => {
    let cursor = index;
    while (parents[cursor] !== cursor) {
      parents[cursor] = parents[parents[cursor]];
      cursor = parents[cursor];
    }
    return cursor;
  };

  const union = (a, b) => {
    const rootA = find(a);
    const rootB = find(b);
    if (rootA !== rootB) parents[rootB] = rootA;
  };

  const connectByKey = (getKey, requireCompatibleDeadline = false) => {
    const groups = new Map();
    items.forEach((job, index) => {
      const key = getKey(job);
      if (!key) return;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(index);
    });

    for (const indexes of groups.values()) {
      if (indexes.length <= 1) continue;
      const groupJobs = indexes.map(index => items[index]);
      if (requireCompatibleDeadline && !areDedupDeadlinesCompatible(groupJobs)) continue;
      const [first, ...rest] = indexes;
      rest.forEach(index => union(first, index));
    }
  };

  connectByKey(job => getDedupKey(job), false);
  connectByKey(job => getConservativeDedupKey(job, knownCompanies), true);

  const components = new Map();
  items.forEach((job, index) => {
    const root = find(index);
    if (!components.has(root)) components.set(root, []);
    components.get(root).push(job);
  });

  return Array.from(components.values());
}

async function saveJobs(jobs) {
  if (jobs.length === 0) return;
  const chunks = [];
  for (let i = 0; i < jobs.length; i += 500) chunks.push(jobs.slice(i, i + 500));
  for (const chunk of chunks) {
    const batch = db.batch();
    for (const job of chunk) {
      batch.set(db.collection('jobs').doc(job.id), stripPrivateFields(job));
    }
    await batch.commit();
  }
  console.log(`Firestore 저장: ${jobs.length}개`);
}

function stripPrivateFields(job) {
  const { _docId, ...stored } = job;
  return stored;
}

function stripRuntimeFields(job) {
  if (!job) return null;
  const { _isExisting, ...stored } = job;
  return stored;
}

async function saveCrawlLog(stats) {
  await db.collection('crawl_logs').add({ ...stats, timestamp: new Date().toISOString() });
}

function cleanList(value, fallback = []) {
  if (!Array.isArray(value)) return Array.isArray(fallback) ? fallback : [];
  const list = value.map(item => String(item || '').trim()).filter(Boolean);
  return list.length > 0 ? list : (Array.isArray(fallback) ? fallback : []);
}

function toNumber(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

main();
