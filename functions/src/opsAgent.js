const { sendMessage } = require('./telegram');
const { getDedupKey, isActiveJob } = require('./normalize');

const SITE_URL = 'https://gujik-944ad.web.app';
const TELEGRAM_MESSAGE_SOFT_LIMIT = 3400;

async function sendDailyOpsReport(db) {
  const metrics = await loadOpsMetrics(db);
  const text = formatDailyOpsReport(metrics);
  await sendMessage(text);
  await saveAgentReport(db, 'daily_ops', metrics, text);
}

async function sendWeeklyBenchmarkReport(db) {
  const metrics = await loadOpsMetrics(db);
  const ideas = buildWeeklyIdeas(metrics);
  const text = formatWeeklyBenchmarkReport(metrics, ideas);
  await sendMessage(text);
  await saveAgentReport(db, 'weekly_benchmark', { ...metrics, ideas }, text);
}

async function sendDailyInterestDigest(db) {
  const today = getKstDateInputValue();
  const [jobs, resultReminders] = await Promise.all([
    loadSummerInternJobs(db),
    loadDueResultReminders(db, today),
  ]);
  const todayNewJobs = jobs.filter(job => isTodayNewInterestJob(job, today));

  const reminderParts = formatResultReminderMessages(resultReminders, today);
  for (const text of reminderParts) {
    await sendMessage(text);
  }
  if (resultReminders.length > 0) {
    await markResultRemindersSent(db, resultReminders, today);
  }

  const newJobParts = formatTodayNewInterestMessages(todayNewJobs, today);
  for (const text of newJobParts) {
    await sendMessage(text);
  }

  const digestParts = formatInterestDigestMessages(jobs);
  for (const text of digestParts) {
    await sendMessage(text);
  }

  const textParts = [...reminderParts, ...newJobParts, ...digestParts];

  await saveAgentReport(db, 'daily_interest_digest', {
    total: jobs.length,
    todayNewTotal: todayNewJobs.length,
    resultReminderTotal: resultReminders.length,
    reminderDate: today,
    generatedAt: new Date().toISOString(),
  }, textParts.join('\n\n'));
}

async function loadSummerInternJobs(db) {
  const snap = await db.collection('jobs').get();
  return snap.docs
    .map(doc => ({ id: doc.id, ...doc.data() }))
    .filter(job => isActiveJob(job))
    .filter(job => isInternJob(job))
    .filter(job => classifyInternPeriod(job).ids.includes('summer'))
    .sort(compareInterestJobs);
}

function formatInterestDigestMessages(jobs) {
  if (jobs.length === 0) {
    return [
      [
        '<b>오늘의 여름방학 인턴 공고</b>',
        '',
        '오늘 기준으로 열린 여름방학 인턴 공고가 없어요.',
        '',
        `<a href="${SITE_URL}">사이트 열기</a>`,
      ].join('\n'),
    ];
  }

  const lines = jobs.map((job, index) => formatInterestJobLine(job, index + 1));
  const chunks = chunkLines(lines);
  return chunks.map((chunk, index) => {
    const header = [
      '<b>오늘의 여름방학 인턴 공고</b>',
      `총 ${jobs.length}개${chunks.length > 1 ? ` · ${index + 1}/${chunks.length}` : ''}`,
      '',
    ].join('\n');
    const footer = `\n\n<a href="${SITE_URL}">사이트에서 전체 보기</a>`;
    return header + chunk.join('\n\n') + footer;
  });
}

function formatTodayNewInterestMessages(jobs, today) {
  if (jobs.length === 0) {
    return [
      [
        '<b>오늘 새 관심 공고</b>',
        `${formatDate(today)} · 새로 들어온 여름방학 인턴 공고 없음`,
        '',
        `<a href="${SITE_URL}">사이트 열기</a>`,
      ].join('\n'),
    ];
  }

  const lines = jobs.map((job, index) => formatInterestJobLine(job, index + 1));
  const chunks = chunkLines(lines);
  return chunks.map((chunk, index) => {
    const header = [
      '<b>오늘 새 관심 공고</b>',
      `${formatDate(today)} · 총 ${jobs.length}개${chunks.length > 1 ? ` · ${index + 1}/${chunks.length}` : ''}`,
      '',
    ].join('\n');
    const footer = `\n\n<a href="${SITE_URL}">오늘 새 공고 보기</a>`;
    return header + chunk.join('\n\n') + footer;
  });
}

function formatInterestJobLine(job, index) {
  const company = escapeHtml(job.company || '회사명 미확인');
  const title = escapeHtml(job.title || '제목 없음');
  const source = escapeHtml(sourceLabel(job.source));
  const experience = escapeHtml(job.experience || '경력 정보 없음');
  const location = escapeHtml(job.location || '위치 미정');
  const deadline = job.deadline ? ` · 마감 ${escapeHtml(formatDate(job.deadline))}` : '';
  const url = escapeHtml(job.url || SITE_URL);

  return [
    `${index}. <b>${company}</b> · ${source}`,
    `<a href="${url}">${title}</a>`,
    `${experience} · ${location}${deadline}`,
  ].join('\n');
}

async function loadDueResultReminders(db, today) {
  const snap = await db.collection('user_favorites')
    .where('resultDate', '==', today)
    .get();

  return snap.docs
    .map(doc => ({ favoriteDocId: doc.id, ...doc.data() }))
    .filter(job => shouldSendResultReminder(job, today))
    .sort(compareResultReminderJobs);
}

function shouldSendResultReminder(job, today) {
  const closedStatuses = new Set(['rejected', 'accepted', 'paused']);
  const status = job.applicationStatus || 'watching';
  if (closedStatuses.has(status)) return false;
  if (job.resultReminderSentFor === today) return false;
  return true;
}

function formatResultReminderMessages(jobs, today) {
  if (jobs.length === 0) return [];

  const lines = jobs.map((job, index) => formatResultReminderLine(job, index + 1));
  const chunks = chunkLines(lines);

  return chunks.map((chunk, index) => {
    const header = [
      '<b>오늘 결과 확인 예정 공고</b>',
      `${formatDate(today)} · 총 ${jobs.length}개${chunks.length > 1 ? ` · ${index + 1}/${chunks.length}` : ''}`,
      '',
    ].join('\n');
    const footer = `\n\n<a href="${SITE_URL}">저장한 공고 열기</a>`;
    return header + chunk.join('\n\n') + footer;
  });
}

function formatResultReminderLine(job, index) {
  const company = escapeHtml(job.company || '회사명 미확인');
  const title = escapeHtml(job.title || '제목 없음');
  const url = escapeHtml(job.url || SITE_URL);
  const status = escapeHtml(applicationStatusLabel(job.applicationStatus));
  const applied = job.appliedDate ? `지원일 ${escapeHtml(formatDate(job.appliedDate))}` : '지원일 미입력';
  const memo = job.applicationMemo ? `\n메모: ${escapeHtml(job.applicationMemo).slice(0, 180)}` : '';

  return [
    `${index}. <b>${company}</b> · ${status}`,
    `<a href="${url}">${title}</a>`,
    `${applied} · 결과 예정일 ${escapeHtml(formatDate(job.resultDate))}${memo}`,
  ].join('\n');
}

function compareResultReminderJobs(a, b) {
  return compareText(a.company, b.company) || compareText(a.title, b.title);
}

function isTodayNewInterestJob(job, today) {
  const crawledDate = getKstDateInputValue(parseDate(job.crawledAt) || new Date(0));
  return crawledDate === today;
}

async function markResultRemindersSent(db, jobs, today) {
  const batch = db.batch();
  const sentAt = new Date().toISOString();

  for (const job of jobs) {
    if (!job.favoriteDocId) continue;
    batch.set(db.collection('user_favorites').doc(job.favoriteDocId), {
      resultReminderSentFor: today,
      resultReminderSentAt: sentAt,
    }, { merge: true });
  }

  await batch.commit();
}

function applicationStatusLabel(status) {
  const map = {
    watching: '관심',
    planned: '지원예정',
    applied: '지원완료',
    interview: '면접',
    rejected: '탈락',
    accepted: '합격',
    paused: '보류',
  };
  return map[status] || '상태 미정';
}

function chunkLines(lines) {
  const chunks = [];
  let current = [];
  let currentLength = 0;

  for (const line of lines) {
    const nextLength = currentLength + line.length + 2;
    if (current.length > 0 && nextLength > TELEGRAM_MESSAGE_SOFT_LIMIT) {
      chunks.push(current);
      current = [];
      currentLength = 0;
    }
    current.push(line);
    currentLength += line.length + 2;
  }

  if (current.length > 0) chunks.push(current);
  return chunks;
}

function compareInterestJobs(a, b) {
  return compareDeadline(a, b) || compareLatest(a, b) || compareText(a.company, b.company);
}

function compareDeadline(a, b) {
  const aTime = deadlineTime(a.deadline);
  const bTime = deadlineTime(b.deadline);
  if (aTime === bTime) return 0;
  return aTime < bTime ? -1 : 1;
}

function compareLatest(a, b) {
  return (Date.parse(b.crawledAt || '') || 0) - (Date.parse(a.crawledAt || '') || 0);
}

function compareText(a, b) {
  return String(a || '').localeCompare(String(b || ''), 'ko');
}

function deadlineTime(value) {
  if (!value) return Number.POSITIVE_INFINITY;
  const parts = String(value).match(/(20\d{2})\D{0,4}(\d{1,2})\D{0,4}(\d{1,2})/);
  if (parts) {
    return Date.UTC(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]), 14, 59, 59, 999);
  }
  const time = Date.parse(value);
  return Number.isFinite(time) ? time : Number.POSITIVE_INFINITY;
}

async function loadOpsMetrics(db) {
  const [jobsSnap, crawlLogSnap] = await Promise.all([
    db.collection('jobs').get(),
    db.collection('crawl_logs').orderBy('timestamp', 'desc').limit(1).get(),
  ]);

  const jobs = jobsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  const now = new Date();
  const soon = new Date(now);
  soon.setDate(soon.getDate() + 7);

  const sourceCounts = {};
  const periodCounts = {};
  const duplicateMap = new Map();
  let internCount = 0;
  let nonInternCount = 0;
  let expiredCount = 0;
  let closingSoonCount = 0;
  let noCompanyCount = 0;
  let noDeadlineCount = 0;

  for (const job of jobs) {
    const source = job.source || 'unknown';
    sourceCounts[source] = (sourceCounts[source] || 0) + 1;

    if (!job.company) noCompanyCount += 1;
    if (!job.deadline) noDeadlineCount += 1;

    const deadline = parseDate(job.deadline);
    if (deadline) {
      if (deadline < now) expiredCount += 1;
      if (deadline >= now && deadline <= soon) closingSoonCount += 1;
    }

    const duplicateKey = getDedupKey(job);
    if (duplicateKey) duplicateMap.set(duplicateKey, (duplicateMap.get(duplicateKey) || 0) + 1);

    if (isInternJob(job)) {
      internCount += 1;
      const period = classifyInternPeriod(job);
      for (const id of period.ids) {
        periodCounts[id] = (periodCounts[id] || 0) + 1;
      }
    } else {
      nonInternCount += 1;
    }
  }

  const duplicateGroups = [...duplicateMap.values()].filter(count => count > 1).length;
  const latestCrawlLog = crawlLogSnap.empty ? null : crawlLogSnap.docs[0].data();

  return {
    total: jobs.length,
    internCount,
    nonInternCount,
    sourceCounts,
    periodCounts,
    duplicateGroups,
    expiredCount,
    closingSoonCount,
    noCompanyCount,
    noDeadlineCount,
    latestCrawlLog,
    generatedAt: new Date().toISOString(),
  };
}

function formatDailyOpsReport(metrics) {
  const sourceLines = topEntries(metrics.sourceCounts, 8)
    .map(([source, count]) => `${escapeHtml(source)} ${count}개`)
    .join(' · ');

  const periodLines = [
    ['summer', '하계/여름방학'],
    ['short', '1~2개월'],
    ['three', '3개월'],
    ['mid', '4~5개월'],
    ['sixPlus', '6개월+'],
    ['conversion', '채용연계'],
    ['unknown', '기간미확인'],
  ].map(([id, label]) => `${label} ${metrics.periodCounts[id] || 0}개`).join(' · ');

  const latest = metrics.latestCrawlLog
    ? `최근 수집: 전체 ${metrics.latestCrawlLog.total || 0}개 / 필터 후 ${metrics.latestCrawlLog.filtered || metrics.latestCrawlLog.newJobs || 0}개`
    : '최근 수집 로그 없음';

  return [
    '<b>Gugujik 일일 운영 점검</b>',
    '',
    `총 공고 ${metrics.total}개`,
    `인턴 ${metrics.internCount}개 / 비인턴 ${metrics.nonInternCount}개`,
    `마감임박 7일 ${metrics.closingSoonCount}개 / 마감 지남 ${metrics.expiredCount}개`,
    `중복 그룹 ${metrics.duplicateGroups}개`,
    `회사명 없음 ${metrics.noCompanyCount}개 / 마감일 없음 ${metrics.noDeadlineCount}개`,
    '',
    `<b>소스 상위</b>\n${sourceLines || '없음'}`,
    '',
    `<b>인턴 기간</b>\n${periodLines}`,
    '',
    escapeHtml(latest),
    '',
    '<a href="https://gujik-944ad.web.app">사이트 열기</a>',
  ].join('\n');
}

function formatWeeklyBenchmarkReport(metrics, ideas) {
  return [
    '<b>Gugujik 주간 벤치마킹 리포트</b>',
    '',
    '<b>이번 주 관찰할 축</b>',
    '국내: 원티드/잡코리아/사람인/링커리어/캐치/슈퍼루키',
    '해외: LinkedIn/Indeed/Glassdoor/Wellfound/Otta/YC Jobs',
    '',
    '<b>현재 제품 상태</b>',
    `인턴 ${metrics.internCount}개 / 기간미확인 ${metrics.periodCounts.unknown || 0}개`,
    `중복 그룹 ${metrics.duplicateGroups}개 / 마감임박 ${metrics.closingSoonCount}개`,
    '',
    '<b>이번 주 개선 후보</b>',
    ...ideas.map((idea, index) => `${index + 1}. ${escapeHtml(idea)}`),
    '',
    '<a href="https://gujik-944ad.web.app">사이트 열기</a>',
  ].join('\n');
}

function buildWeeklyIdeas(metrics) {
  const ideas = [];

  if ((metrics.periodCounts.unknown || 0) > Math.max(20, metrics.internCount * 0.4)) {
    ideas.push('인턴 기간 미확인 공고가 많으니, 상세 페이지 추가 크롤링 또는 기간 추출 규칙 보강이 우선입니다.');
  }
  if (metrics.nonInternCount > metrics.internCount * 0.5) {
    ideas.push('현재 DB에 비인턴 공고가 많이 남아 있으니, 개인 모드에서는 인턴 기본 필터를 유지하고 오래된 비인턴 정리를 검토하세요.');
  }
  if (metrics.closingSoonCount > 0) {
    ideas.push('마감임박 공고를 상단에 별도 섹션으로 띄우면 지원 타이밍을 놓칠 가능성이 줄어듭니다.');
  }
  if (metrics.noCompanyCount > 0) {
    ideas.push('회사명 누락 공고는 카드 신뢰도가 낮으니 소스별 회사명 파싱을 보강하세요.');
  }

  ideas.push('지원 상태를 관심/지원예정/지원완료/숨김으로 관리하면 개인용 도구의 체감 가치가 커집니다.');
  ideas.push('대기업/외국계/스타트업 필터와 인턴 기간 필터를 조합한 프리셋을 만들면 여름방학 인턴 탐색 속도가 빨라집니다.');

  return ideas.slice(0, 6);
}

async function saveAgentReport(db, type, metrics, text) {
  await db.collection('agent_reports').add({
    type,
    metrics,
    text,
    createdAt: new Date().toISOString(),
  });
}

function classifyInternPeriod(job) {
  const text = normalizeText(`${job.title || ''} ${job.description || ''} ${job.experience || ''} ${job.employmentType || ''}`);
  const ids = [];

  if (/하계|여름\s*방학|summer/.test(text)) ids.push('summer');
  if (/채용\s*연계|채용연계|전환형|정규직\s*전환|conversion/.test(text)) ids.push('conversion');

  for (const month of extractMonths(text)) {
    const id = durationIdFromMonth(month);
    if (id && !ids.includes(id)) ids.push(id);
  }

  const hasDuration = ids.some(id => ['summer', 'short', 'three', 'mid', 'sixPlus'].includes(id));
  if (!hasDuration) ids.push('unknown');
  return { ids };
}

function extractMonths(text) {
  const months = [];
  const rangeRegex = /(\d{1,2})\s*[~-]\s*(\d{1,2})\s*(?:개월|month|months)/g;
  const singleRegex = /(\d{1,2})\s*(?:개월|month|months)/g;
  let match;

  while ((match = rangeRegex.exec(text)) !== null) {
    months.push(Number(match[1]), Number(match[2]));
  }
  while ((match = singleRegex.exec(text)) !== null) {
    months.push(Number(match[1]));
  }

  return months.filter(month => Number.isFinite(month) && month > 0 && month <= 24);
}

function durationIdFromMonth(month) {
  if (month <= 2) return 'short';
  if (month === 3) return 'three';
  if (month <= 5) return 'mid';
  return 'sixPlus';
}

function isInternJob(job) {
  return /인턴|intern|internship|어시스턴트|assistant|trainee|체험형/i.test(
    `${job.title || ''} ${job.description || ''} ${job.experience || ''} ${job.employmentType || ''}`
  );
}

function parseDate(value) {
  if (!value) return null;
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time) : null;
}

function getKstDateInputValue(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function formatDate(value) {
  if (!value) return '';
  const parts = String(value).match(/(20\d{2})\D{0,4}(\d{1,2})\D{0,4}(\d{1,2})/);
  if (parts) return `${Number(parts[2])}/${Number(parts[3])}`;

  const date = parseDate(value);
  if (!date) return String(value).slice(0, 12);
  return `${date.getMonth() + 1}/${date.getDate()}`;
}

function sourceLabel(source) {
  const key = String(source || '').replace(/^naver_/, '');
  const map = {
    wanted: '원티드',
    saramin: '사람인',
    naver: '네이버',
    jobkorea: '잡코리아',
    linkareer: '링커리어',
    catch: '캐치',
    superookie: '슈퍼루키',
    indieswork: '인디스워크',
    incruit: '인크루트',
    remember: '리멤버',
    jasoseol: '자소설닷컴',
  };
  return map[key] || key || '기타';
}

function topEntries(record, limit) {
  return Object.entries(record || {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit);
}

function normalizeText(value) {
  return String(value || '').toLowerCase();
}

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

module.exports = {
  sendDailyInterestDigest,
  sendDailyOpsReport,
  sendWeeklyBenchmarkReport,
  loadOpsMetrics,
  classifyInternPeriod,
  loadDueResultReminders,
};
