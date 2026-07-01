const { onSchedule } = require('firebase-functions/v2/scheduler');
const { onRequest } = require('firebase-functions/v2/https');
const admin = require('firebase-admin');

const { crawlWanted } = require('./crawlers/wanted');
const { crawlSaramin } = require('./crawlers/saramin');
const { crawlNaver } = require('./crawlers/naver');
const { crawlRocketpunch } = require('./crawlers/rocketpunch');
const { crawlJobkorea } = require('./crawlers/jobkorea');
const { crawlLinkareer } = require('./crawlers/linkareer');
const { crawlCatch } = require('./crawlers/catch');
const { crawlIndieswork } = require('./crawlers/indieswork');
const { crawlIncruit } = require('./crawlers/incruit');
const { crawlSuperookie } = require('./crawlers/superookie');
const { crawlRemember } = require('./crawlers/remember');
const { crawlJasoseol } = require('./crawlers/jasoseol');
const { crawlSamsung } = require('./crawlers/samsung');
const { crawlLgCareers } = require('./crawlers/lgcareers');
const { crawlLotte } = require('./crawlers/lotte');
const { crawlNaverCareers } = require('./crawlers/navercareers');
const { crawlKakaoCareers } = require('./crawlers/kakaocareers');
const { crawlToss } = require('./crawlers/toss');
const { crawlCj } = require('./crawlers/cj');
const { crawlSkCareers } = require('./crawlers/skcareers');
const { crawlGroupby } = require('./crawlers/groupby');
const {
  matchesFilter,
  getDedupKey,
  getConservativeDedupKey,
  buildKnownCompaniesForDedup,
  areDedupDeadlinesCompatible,
  mergeDuplicateJobs,
  mergeJobGroup,
  isActiveJob,
} = require('./normalize');
const { sendMessage } = require('./telegram');
const { sendDailyInterestDigest, sendDailyOpsReport, sendWeeklyBenchmarkReport } = require('./opsAgent');
const { rebuildDuplicateGroups } = require('./grouping');
const config = require('./config');

admin.initializeApp();
const db = admin.firestore();

// 매일 오전 8시 30분 (KST) 자동 수집. 9시 관심 공고 알림 전에 데이터를 갱신한다.
exports.crawlJobs = onSchedule(
  {
    schedule: '30 8 * * *',
    timeZone: 'Asia/Seoul',
    region: 'us-central1',
    memory: '512MiB',
    timeoutSeconds: 540,
  },
  async () => {
    await runCrawl();
  }
);

// 수동 실행용 HTTP 엔드포인트 (테스트/강제 실행)
exports.crawlJobsManual = onRequest(
  { region: 'us-central1', memory: '512MiB', timeoutSeconds: 540, invoker: 'public' },
  async (req, res) => {
    // 간단한 보안: 쿼리에 secret 필요
    if (req.query.secret !== process.env.MANUAL_SECRET) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    await runCrawl();
    res.json({ ok: true, message: '크롤링 완료' });
  }
);

// 매일 오전 9시 (KST) 여름방학 인턴 관심 공고 알림
exports.dailyInterestDigest = onSchedule(
  {
    schedule: '0 9 * * *',
    timeZone: 'Asia/Seoul',
    region: 'us-central1',
    memory: '512MiB',
    timeoutSeconds: 120,
  },
  async () => {
    await sendDailyInterestDigest(db);
  }
);

// 매일 오전 9시 30분 (KST) 운영 상태 리포트
exports.dailyOpsReport = onSchedule(
  {
    schedule: '30 9 * * *',
    timeZone: 'Asia/Seoul',
    region: 'us-central1',
    memory: '512MiB',
    timeoutSeconds: 120,
  },
  async () => {
    await sendDailyOpsReport(db);
  }
);

// 매주 월요일 오전 10시 (KST) 벤치마킹/개선 아이디어 리포트
exports.weeklyBenchmarkReport = onSchedule(
  {
    schedule: '0 10 * * 1',
    timeZone: 'Asia/Seoul',
    region: 'us-central1',
    memory: '512MiB',
    timeoutSeconds: 120,
  },
  async () => {
    await sendWeeklyBenchmarkReport(db);
  }
);

exports.adminStats = onRequest(
  { region: 'us-central1', memory: '512MiB', timeoutSeconds: 120, invoker: 'public' },
  async (req, res) => {
    setCorsHeaders(req, res);
    if (req.method === 'OPTIONS') {
      return res.status(204).send('');
    }

    try {
      const token = getBearerToken(req);
      if (!token) return res.status(401).json({ error: 'Unauthorized' });

      const decoded = await admin.auth().verifyIdToken(token);
      const adminSnap = await db.collection('admin_users').doc(decoded.uid).get();
      if (!adminSnap.exists) return res.status(403).json({ error: 'Forbidden' });

      const [
        authStats,
        totalJobs,
        hiddenDuplicateJobs,
        userActivity,
        favoriteUsage,
        jobSourceStats,
        savedJobs,
        hiddenJobs,
        analysisRequests,
        snapshotRequests,
        recentCrawlLogs,
      ] = await Promise.all([
        loadAuthUserStats(),
        countCollection(db.collection('jobs')),
        countQuery(db.collection('jobs').where('isDuplicateHidden', '==', true)),
        loadUserActivityStats(),
        loadFavoriteUsageStats(),
        loadJobSourceStats(),
        countCollectionGroup('user_favorites'),
        countCollectionGroup('user_hidden_jobs'),
        countCollectionGroup('analysis_requests'),
        countCollectionGroup('snapshot_requests'),
        loadRecentCrawlLogs(),
      ]);

      res.json({
        ok: true,
        generatedAt: new Date().toISOString(),
        stats: {
          authUserCount: authStats.totalUsers,
          newUsersToday: authStats.newUsersToday,
          newUsersLast7Days: authStats.newUsersLast7Days,
          activeToday: Math.max(authStats.activeToday, userActivity.activeToday),
          activeLast7Days: Math.max(authStats.activeLast7Days, userActivity.activeLast7Days),
          usersWithActivity: userActivity.usersWithActivity,
          totalVisits: userActivity.totalVisits,
          totalJobs,
          visibleJobs: Math.max(0, totalJobs - hiddenDuplicateJobs),
          hiddenDuplicateJobs,
          savedJobs,
          savedJobsWithMemo: favoriteUsage.savedJobsWithMemo,
          savedJobsWithAttachment: favoriteUsage.savedJobsWithAttachment,
          hiddenJobs,
          analysisRequests,
          snapshotRequests,
        },
        applicationStatusCounts: favoriteUsage.applicationStatusCounts,
        jobSourceStats,
        recentCrawlLogs,
      });
    } catch (err) {
      console.error('[adminStats] failed:', err.message);
      res.status(500).json({ error: 'Internal error' });
    }
  }
);

async function runCrawl() {
  console.log('크롤링 시작:', new Date().toISOString());

  try {
    const runtimeConfig = await loadRuntimeConfig();

    // 1. 크롤링
    const { allJobs: allRaw, sourceCounts } = await crawlEnabledSources(runtimeConfig);

    console.log(`전체 수집: ${allRaw.length}개`);

    // 2. 필터 적용
    const filtered = allRaw.filter(job => matchesFilter(job, runtimeConfig.filters));
    console.log(`필터 후: ${filtered.length}개`);

    // 3. 기존 DB와 비교해서 같은 공고는 새 카드로 만들지 않고 대표 공고에 병합
    const existingJobs = await getExistingJobs();
    const { newJobs, duplicateUpdates } = mergeIncomingJobs(filtered, existingJobs);
    console.log(`신규 후보: ${newJobs.length}개 / 기존 공고 병합: ${duplicateUpdates.size}개`);

    // 4. 같은 수집 배치 안에서 한 번 더 중복 제거
    const dedupedJobs = mergeDuplicateJobs(newJobs);
    console.log(`중복 제거 후: ${dedupedJobs.length}개`);

    // 5. Firestore 저장 (배치)
    await saveJobs(dedupedJobs);
    await saveJobUpdates(duplicateUpdates);

    // 6. 오래된 공고, 마감 지난 공고, 이미 쌓인 중복 공고 정리
    await cleanOldJobs();
    await cleanExpiredJobs();
    await cleanDuplicateJobs();
    await rebuildDuplicateGroups(db, { isActiveJob });

    // 7. 크롤링 로그 저장
    await saveCrawlLog({
      total: allRaw.length,
      filtered: filtered.length,
      newJobs: dedupedJobs.length,
      sources: sourceCounts,
      settings: {
        sources: runtimeConfig.sources,
        jobKeywords: runtimeConfig.filters.jobKeywords,
        locations: runtimeConfig.filters.locations,
        careerTypes: runtimeConfig.filters.careerTypes,
        minYears: runtimeConfig.filters.minYears,
        maxYears: runtimeConfig.filters.maxYears,
      },
    });

    console.log('크롤링 완료');
  } catch (err) {
    console.error('크롤링 실패:', err);
    await sendMessage(`크롤링 오류: ${err.message}`);
    throw err;
  }
}

async function loadRuntimeConfig() {
  try {
    const snap = await db.collection('settings').doc('default').get();
    if (!snap.exists) return config;

    const settings = snap.data() || {};
    const filters = {
      ...config.filters,
      jobKeywords: cleanList(settings.jobKeywords, config.filters.jobKeywords),
      locations: cleanList(settings.locations, config.filters.locations),
      employmentTypes: cleanList(settings.employmentTypes, config.filters.employmentTypes),
      careerTypes: cleanList(settings.careerTypes, config.filters.careerTypes),
      requiredSkills: cleanList(settings.requiredSkills, config.filters.requiredSkills),
      includeRemote: typeof settings.includeRemote === 'boolean' ? settings.includeRemote : config.filters.includeRemote,
      minYears: toNumber(settings.minYears, config.filters.minYears),
      maxYears: toNumber(settings.maxYears, config.filters.maxYears),
    };

    const runtimeConfig = {
      ...config,
      sources: cleanList(settings.sources, config.sources),
      filters,
      naver: {
        ...config.naver,
        urls: cleanList(settings.naverUrls, config.naver?.urls || []),
        maxPages: toNumber(settings.naverMaxPages, config.naver?.maxPages || 5),
        includeClosed: typeof settings.includeClosed === 'boolean' ? settings.includeClosed : !!config.naver?.includeClosed,
      },
    };

    console.log('[설정] Firestore settings/default 적용:', JSON.stringify({
      sources: runtimeConfig.sources,
      filters: runtimeConfig.filters,
      naverUrls: runtimeConfig.naver.urls.length,
    }));

    return runtimeConfig;
  } catch (err) {
    console.error('[설정] Firestore 설정 로딩 실패, 기본 설정 사용:', err.message);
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
      console.error(`[${source}] 크롤링 실패:`, result.reason?.message || result.reason);
    }
  });

  return { allJobs, sourceCounts };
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

async function getExistingJobs() {
  const snap = await db.collection('jobs')
    .select(
      'id',
      'title',
      'company',
      'location',
      'experience',
      'minExperience',
      'maxExperience',
      'careerType',
      'skills',
      'deadline',
      'url',
      'description',
      'isRemote',
      'employmentType',
      'salary',
      'sourceName',
      'viaSource',
      'source',
      'crawledAt',
      'alternateUrls',
      'mergedSources',
      'duplicateCount'
    )
    .get();

  return snap.docs.map(doc => ({
    _docId: doc.id,
    id: doc.get('id') || doc.id,
    ...doc.data(),
  }));
}

function mergeIncomingJobs(incomingJobs, existingJobs) {
  const existingIds = new Set(existingJobs.map(job => job.id || job._docId));
  const duplicateUpdates = new Map();
  const existingTagged = existingJobs.map(job => ({ ...job, _isIncoming: false }));
  const incomingCandidates = incomingJobs
    .filter(job => !existingIds.has(job.id))
    .map(job => ({ ...job, _isIncoming: true }));

  const newJobs = [];
  for (const group of buildDedupGroups([...existingTagged, ...incomingCandidates])) {
    const incomingGroup = group.filter(job => job._isIncoming);
    if (incomingGroup.length === 0) continue;

    const existingGroup = group.filter(job => !job._isIncoming);
    const merged = mergeJobGroup(group);
    if (!merged) continue;

    if (existingGroup.length === 0) {
      newJobs.push(stripRuntimeFields(merged));
      continue;
    }

    const representative = mergeJobGroup(existingGroup) || existingGroup[0];
    const keepDocId = representative._docId || existingGroup[0]._docId;
    merged._docId = keepDocId;
    merged.id = representative.id || keepDocId;
    duplicateUpdates.set(keepDocId, stripPrivateFields(stripRuntimeFields(merged)));
  }

  return { newJobs, duplicateUpdates };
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

  // Firestore 배치 쓰기 (최대 500개씩)
  const chunks = [];
  for (let i = 0; i < jobs.length; i += 500) {
    chunks.push(jobs.slice(i, i + 500));
  }

  for (const chunk of chunks) {
    const batch = db.batch();
    for (const job of chunk) {
      const ref = db.collection('jobs').doc(job.id);
      batch.set(ref, stripPrivateFields(job));
    }
    await batch.commit();
  }
  console.log(`Firestore 저장 완료: ${jobs.length}개`);
}

async function saveJobUpdates(updates) {
  const entries = Array.from(updates.entries());
  if (entries.length === 0) return;

  for (let i = 0; i < entries.length; i += 450) {
    const batch = db.batch();
    for (const [docId, job] of entries.slice(i, i + 450)) {
      batch.set(db.collection('jobs').doc(docId), stripPrivateFields(job));
    }
    await batch.commit();
  }

  console.log(`중복 대표 공고 업데이트: ${entries.length}개`);
}

async function cleanOldJobs() {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 30);

  const snap = await db.collection('jobs')
    .where('crawledAt', '<', cutoff.toISOString())
    .limit(500)
    .get();

  if (snap.empty) return;

  const batch = db.batch();
  snap.docs.forEach(doc => batch.delete(doc.ref));
  await batch.commit();
  console.log(`오래된 공고 삭제: ${snap.size}개`);
}

async function cleanExpiredJobs() {
  const snap = await db.collection('jobs')
    .where('deadline', '<', getKstTodayYmd())
    .select('deadline')
    .limit(500)
    .get();

  if (snap.empty) return;

  const expiredDocs = snap.docs.filter(doc => !isActiveJob({ deadline: doc.get('deadline') }));
  if (expiredDocs.length === 0) return;

  const chunks = [];
  for (let i = 0; i < expiredDocs.length; i += 500) {
    chunks.push(expiredDocs.slice(i, i + 500));
  }

  for (const chunk of chunks) {
    const batch = db.batch();
    chunk.forEach(doc => batch.delete(doc.ref));
    await batch.commit();
  }

  console.log(`마감 지난 공고 삭제: ${expiredDocs.length}개`);
}

async function cleanDuplicateJobs() {
  const snap = await db.collection('jobs').get();
  if (snap.empty) return;

  const jobs = snap.docs
    .map(doc => ({ _docId: doc.id, id: doc.get('id') || doc.id, ...doc.data() }))
    .filter(job => isActiveJob(job));

  const operations = [];
  let removed = 0;

  for (const group of buildDedupGroups(jobs)) {
    if (group.length <= 1) continue;

    const merged = mergeJobGroup(group);
    if (!merged) continue;
    const keepDocId = merged._docId || group[0]._docId;
    merged._docId = keepDocId;
    merged.id = merged.id || keepDocId;
    operations.push({ type: 'set', docId: keepDocId, job: stripPrivateFields(stripRuntimeFields(merged)) });

    for (const job of group) {
      if (job._docId !== keepDocId) {
        operations.push({ type: 'delete', docId: job._docId });
        removed += 1;
      }
    }
  }

  if (operations.length === 0) return;

  for (let i = 0; i < operations.length; i += 450) {
    const batch = db.batch();
    for (const operation of operations.slice(i, i + 450)) {
      const ref = db.collection('jobs').doc(operation.docId);
      if (operation.type === 'delete') batch.delete(ref);
      else batch.set(ref, operation.job);
    }
    await batch.commit();
  }

  console.log(`중복 공고 병합 정리: ${removed}개 삭제`);
}

function getKstTodayYmd() {
  const now = new Date(Date.now() + 9 * 60 * 60 * 1000);
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  const day = String(now.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getKstTodayStartTime() {
  return Date.parse(`${getKstTodayYmd()}T00:00:00+09:00`);
}

function stripPrivateFields(job) {
  const { _docId, ...stored } = job;
  return stored;
}

function stripRuntimeFields(job) {
  const { _isIncoming, ...stored } = job;
  return stored;
}

async function saveCrawlLog(stats) {
  await db.collection('crawl_logs').add({
    ...stats,
    timestamp: new Date().toISOString(),
  });
}

function setCorsHeaders(req, res) {
  const origin = req.get('origin') || '';
  const allowedOrigins = new Set([
    'https://gujik-944ad.web.app',
    'https://gujik-944ad.firebaseapp.com',
    'http://localhost:5173',
    'http://127.0.0.1:5173',
  ]);
  if (allowedOrigins.has(origin)) {
    res.set('Access-Control-Allow-Origin', origin);
  }
  res.set('Vary', 'Origin');
  res.set('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
}

function getBearerToken(req) {
  const header = String(req.get('authorization') || '');
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1] : '';
}

async function loadAuthUserStats() {
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;
  const todayStart = getKstTodayStartTime();
  let totalUsers = 0;
  let newUsersToday = 0;
  let newUsersLast7Days = 0;
  let activeToday = 0;
  let activeLast7Days = 0;
  let pageToken;
  do {
    const result = await admin.auth().listUsers(1000, pageToken);
    totalUsers += result.users.length;
    for (const user of result.users) {
      const createdAt = Date.parse(user.metadata.creationTime || '');
      const lastSignInAt = Date.parse(user.metadata.lastSignInTime || '');
      if (Number.isFinite(createdAt)) {
        if (createdAt >= todayStart) newUsersToday += 1;
        if (createdAt >= now - 7 * dayMs) newUsersLast7Days += 1;
      }
      if (Number.isFinite(lastSignInAt)) {
        if (lastSignInAt >= todayStart) activeToday += 1;
        if (lastSignInAt >= now - 7 * dayMs) activeLast7Days += 1;
      }
    }
    pageToken = result.pageToken;
  } while (pageToken);
  return { totalUsers, newUsersToday, newUsersLast7Days, activeToday, activeLast7Days };
}

async function countCollection(ref) {
  return countQuery(ref);
}

async function countCollectionGroup(name) {
  return countQuery(db.collectionGroup(name));
}

async function countQuery(ref) {
  if (typeof ref.count === 'function') {
    const snap = await ref.count().get();
    return snap.data().count || 0;
  }
  const snap = await ref.select().get();
  return snap.size;
}

async function loadUserActivityStats() {
  try {
    const snap = await db.collectionGroup('activity').get();
    const now = Date.now();
    const todayStart = getKstTodayStartTime();
    const sevenDaysAgo = now - 7 * 24 * 60 * 60 * 1000;
    const userIds = new Set();
    let activeToday = 0;
    let activeLast7Days = 0;
    let totalVisits = 0;

    snap.docs.forEach(doc => {
      const data = doc.data() || {};
      if (data.uid) userIds.add(data.uid);
      totalVisits += Number(data.visitCount || 0);
      const lastSeenAt = toMillis(data.lastSeenAt);
      if (Number.isFinite(lastSeenAt)) {
        if (lastSeenAt >= todayStart) activeToday += 1;
        if (lastSeenAt >= sevenDaysAgo) activeLast7Days += 1;
      }
    });

    return {
      usersWithActivity: userIds.size || snap.size,
      activeToday,
      activeLast7Days,
      totalVisits,
    };
  } catch (err) {
    console.error('[adminStats] activity stats failed:', err.message);
    return { usersWithActivity: 0, activeToday: 0, activeLast7Days: 0, totalVisits: 0 };
  }
}

async function loadFavoriteUsageStats() {
  try {
    const snap = await db.collectionGroup('user_favorites').get();
    const applicationStatusCounts = {};
    let savedJobsWithMemo = 0;
    let savedJobsWithAttachment = 0;

    snap.docs.forEach(doc => {
      const data = doc.data() || {};
      const status = String(data.applicationStatus || 'watching');
      applicationStatusCounts[status] = (applicationStatusCounts[status] || 0) + 1;
      if (String(data.applicationMemo || '').trim()) savedJobsWithMemo += 1;
      if (Array.isArray(data.attachments) && data.attachments.length > 0) savedJobsWithAttachment += 1;
    });

    return { applicationStatusCounts, savedJobsWithMemo, savedJobsWithAttachment };
  } catch (err) {
    console.error('[adminStats] favorite usage stats failed:', err.message);
    return { applicationStatusCounts: {}, savedJobsWithMemo: 0, savedJobsWithAttachment: 0 };
  }
}

async function loadJobSourceStats() {
  try {
    const snap = await db.collection('jobs')
      .select('source', 'sourceName', 'isDuplicateHidden')
      .get();
    const sourceCounts = {};
    const visibleSourceCounts = {};

    snap.docs.forEach(doc => {
      const source = String(doc.get('source') || doc.get('sourceName') || 'unknown');
      sourceCounts[source] = (sourceCounts[source] || 0) + 1;
      if (doc.get('isDuplicateHidden') !== true) {
        visibleSourceCounts[source] = (visibleSourceCounts[source] || 0) + 1;
      }
    });

    return {
      sourceCounts: sortCountObject(sourceCounts),
      visibleSourceCounts: sortCountObject(visibleSourceCounts),
    };
  } catch (err) {
    console.error('[adminStats] source stats failed:', err.message);
    return { sourceCounts: {}, visibleSourceCounts: {} };
  }
}

function sortCountObject(value) {
  return Object.fromEntries(
    Object.entries(value || {}).sort((a, b) => Number(b[1] || 0) - Number(a[1] || 0))
  );
}

function toMillis(value) {
  if (!value) return Number.NaN;
  if (typeof value.toMillis === 'function') return value.toMillis();
  if (typeof value.toDate === 'function') return value.toDate().getTime();
  const parsed = Date.parse(String(value));
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

async function loadRecentCrawlLogs() {
  try {
    const snap = await db.collection('crawl_logs')
      .orderBy('timestamp', 'desc')
      .limit(5)
      .get();
    return snap.docs.map(doc => {
      const data = doc.data() || {};
      return {
        id: doc.id,
        timestamp: data.timestamp || '',
        total: data.total || 0,
        filtered: data.filtered || 0,
        newJobs: data.newJobs ?? data.saved ?? 0,
        sources: data.sources || {},
      };
    });
  } catch (err) {
    console.error('[adminStats] recent crawl logs failed:', err.message);
    return [];
  }
}
