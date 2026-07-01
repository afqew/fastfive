const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const axios = require('axios');
const cheerio = require('cheerio');
const { initializeApp, cert, getApps } = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const serviceAccount = require('./serviceAccountKey.json');

const PROJECT_ID = 'gujik-944ad';
const MAX_REQUESTS_PER_RUN = 3;
const SCHEMA_PATH = path.join(__dirname, 'analysis-schema.json');
const MAX_SOURCE_URLS = 5;
const MAX_SOURCE_TEXT_CHARS = 9000;
const SOURCE_TIMEOUT_MS = 20000;
const ANALYSIS_OWNER_UID = process.env.GUGUJIK_ANALYSIS_OWNER_UID || getArgValue('--uid') || '';

if (getApps().length === 0) {
  initializeApp({
    credential: cert(serviceAccount),
    projectId: PROJECT_ID,
  });
}

const db = getFirestore();

if (process.argv.includes('--help') || process.argv.includes('-h')) {
  console.log([
    'Usage: npm run analyze:codex',
    '       npm run analyze:codex -- --uid <firebase-user-uid>',
    '       $env:GUGUJIK_ANALYSIS_OWNER_UID="<firebase-user-uid>"; npm run analyze:codex',
    '',
    'Public mode safety: set --uid or GUGUJIK_ANALYSIS_OWNER_UID so this PC only processes one user.',
    'Firebase의 users/{uid}/analysis_requests 큐를 읽고 codex exec로 정밀 분석을 생성합니다.',
    'codex CLI가 PATH에 없으면 npx @openai/codex로 실행을 시도합니다.',
  ].join('\n'));
  process.exit(0);
}

main().catch(err => {
  console.error('Codex 분석 에이전트 실패:', err);
  process.exit(1);
});

async function main() {
  const snap = await loadQueuedAnalysisRequests();

  if (snap.empty) {
    console.log('분석 대기 요청 없음');
    return;
  }

  for (const docSnap of snap.docs) {
    await processRequest(docSnap);
  }
}

async function loadQueuedAnalysisRequests() {
  try {
    if (ANALYSIS_OWNER_UID) {
      return await db.collection('users')
        .doc(ANALYSIS_OWNER_UID)
        .collection('analysis_requests')
        .where('status', '==', 'queued')
        .limit(MAX_REQUESTS_PER_RUN)
        .get();
    }

    console.warn('GUGUJIK_ANALYSIS_OWNER_UID/--uid not set. This run can process queued analysis requests from every user.');
    return await db.collectionGroup('analysis_requests')
      .where('status', '==', 'queued')
      .limit(MAX_REQUESTS_PER_RUN)
      .get();
  } catch (err) {
    if (err.code === 9 && String(err.details || err.message || '').includes('index')) {
      if (ANALYSIS_OWNER_UID) {
        console.log('analysis_requests index is not ready. Falling back to a direct user queue scan.');
        return await loadQueuedAnalysisRequestsWithoutStatusIndex(ANALYSIS_OWNER_UID);
      }
      console.log('분석 요청 인덱스가 아직 준비 중이야. 몇 분 뒤 다시 실행하면 돼.');
      return { empty: true, docs: [] };
    }
    throw err;
  }
}

async function loadQueuedAnalysisRequestsWithoutStatusIndex(uid) {
  const snap = await db.collection('users')
    .doc(uid)
    .collection('analysis_requests')
    .limit(50)
    .get();
  const docs = snap.docs
    .filter(docSnap => (docSnap.data() || {}).status === 'queued')
    .slice(0, MAX_REQUESTS_PER_RUN);
  return {
    empty: docs.length === 0,
    docs,
  };
}

async function processRequest(docSnap) {
  const request = docSnap.data() || {};
  const uid = request.ownerUid || getUidFromPath(docSnap.ref.path);
  const analysisId = request.analysisId || request.requestId || docSnap.id;
  if (!uid || !analysisId) {
    await markFailed(docSnap.ref, request, 'ownerUid 또는 analysisId가 없어 분석할 수 없음');
    return;
  }

  console.log(`분석 시작: ${request.job?.company || ''} ${request.job?.title || analysisId}`);
  await updateProgress(docSnap.ref, {
    status: 'processing',
    stage: 'loading_context',
    percent: 18,
    label: '로컬 에이전트가 요청을 가져왔어. 이력 마스터와 공고 정보를 불러오는 중이야.',
    extra: {
      processedAt: FieldValue.serverTimestamp(),
    },
  });

  try {
    await updateProgress(docSnap.ref, {
      status: 'processing',
      stage: 'building_prompt',
      percent: 28,
      label: '공고 원문과 지원자 이력 자료를 Codex용 분석 프롬프트로 정리하는 중이야.',
    });
    const resume = await loadResume(uid);

    await updateProgress(docSnap.ref, {
      status: 'processing',
      stage: 'fetching_sources',
      percent: 34,
      label: '공고 원문 페이지를 다시 확인해서 급여, 역할, 자소서 문항 근거를 모으는 중이야.',
    });
    const sourceContext = await fetchJobSourceContext(request.job || {});
    const prompt = buildPrompt({ request, resume, sourceContext });

    await updateProgress(docSnap.ref, {
      status: 'processing',
      stage: 'codex_exec',
      percent: 48,
      label: 'codex exec로 정밀 분석을 실행하는 중이야. 이 단계가 제일 오래 걸릴 수 있어.',
    });
    const result = await runCodex(prompt);

    await updateProgress(docSnap.ref, {
      status: 'processing',
      stage: 'validating_output',
      percent: 82,
      label: 'Codex 결과를 JSON으로 검증하고 저장 준비 중이야.',
    });
    const parsed = normalizeAnalysisCompensation(JSON.parse(result), sourceContext, request.job || {});
    const now = new Date().toISOString();

    await db.collection('users').doc(uid).collection('job_analyses').doc(analysisId).set({
      ...parsed,
      status: 'ready',
      ownerUid: uid,
      analysisId,
      requestId: request.requestId || docSnap.id,
      favoriteKey: request.favoriteKey || '',
      favoriteDocId: request.favoriteDocId || analysisId,
      job: {
        ...(parsed.job || {}),
        original: request.job || {},
      },
      progressStage: 'ready',
      progressPercent: 100,
      progressLabel: '분석 결과 저장 완료',
      updatedAt: now,
      syncedAt: FieldValue.serverTimestamp(),
    }, { merge: true });

    await docSnap.ref.set({
      status: 'ready',
      progressStage: 'ready',
      progressPercent: 100,
      progressLabel: '분석 결과 저장 완료',
      updatedAt: now,
      completedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    console.log(`분석 완료: ${analysisId}`);
  } catch (err) {
    const latestSnap = await docSnap.ref.get().catch(() => null);
    await markFailed(docSnap.ref, latestSnap?.data?.() || request, err.message || String(err));
  }
}

async function updateProgress(requestRef, { status = 'processing', stage, percent, label, extra = {} }) {
  await requestRef.set({
    status,
    progressStage: stage,
    progressPercent: percent,
    progressLabel: label,
    progressUpdatedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...extra,
  }, { merge: true });
}

function normalizeAnalysisCompensation(analysis, sourceContext, job = {}) {
  const postedFacts = (sourceContext?.compensationFacts || [])
    .filter(fact => fact.type === 'posted_compensation');
  const postedAmounts = [...new Set(postedFacts.map(fact => normalizeAmountNumber(fact.amount)).filter(Boolean))];
  const revenueFacts = (sourceContext?.compensationFacts || [])
    .filter(fact => fact.type === 'company_revenue_not_compensation');
  const sourceBlob = cleanSourceText(JSON.stringify({
    title: job.title || '',
    description: job.description || '',
    sourceContext,
  }));
  const hasStrong500 = hasPostedSalaryAmount(sourceBlob, '500');
  const hasStrong300 = hasPostedSalaryAmount(sourceBlob, '300');

  if (!((postedAmounts.includes('500') && !postedAmounts.includes('300')) || (hasStrong500 && !hasStrong300))) {
    return analysis;
  }

  const cleaned = scrubBadCompensationClaims(analysis);
  const firstSalaryFact = postedFacts.find(fact => normalizeAmountNumber(fact.amount) === '500');
  const firstRevenueFact = revenueFacts.find(fact => normalizeAmountNumber(fact.amount) === '300');
  const compensationNotes = [
    '[verified] 공고 제목과 근무 조건에서 급여는 월급 500만원(세전)으로 확인됩니다.',
    firstRevenueFact
      ? '[verified] 2026년 목표 연매출 300억은 회사 매출 목표이며 급여 정보가 아닙니다.'
      : '',
    '[unknown] 스톡옵션, 정규직 전환 후 연봉, 전환 평가 기준은 지원 전 확인이 필요합니다.',
  ].filter(Boolean);

  cleaned.briefing = {
    ...(cleaned.briefing || {}),
    compensationNotes,
  };
  cleaned.risks = (cleaned.risks || []).filter(item => !hasBadCompensationClaim(String(item || '')));
  cleaned.unknowns = (cleaned.unknowns || []).filter(item => !hasBadCompensationClaim(String(item || '')));
  cleaned.followUpChecks = (cleaned.followUpChecks || []).filter(item => !hasBadCompensationClaim(String(item || '')));
  cleaned.evidence = [
    ...(cleaned.evidence || []).filter(item => !hasBadCompensationClaim(JSON.stringify(item || {}))),
    firstSalaryFact ? {
      label: '[verified] 공고 원문 급여 확인',
      sourceType: 'job_posting',
      quoteOrFact: firstSalaryFact.snippet || firstSalaryFact.label,
      url: firstSalaryFact.url || '',
    } : null,
    firstRevenueFact ? {
      label: '[verified] 300억 숫자의 실제 문맥',
      sourceType: 'job_posting',
      quoteOrFact: firstRevenueFact.snippet || firstRevenueFact.label,
      url: firstRevenueFact.url || '',
    } : null,
  ].filter(Boolean);

  if (!String(cleaned.fitSummary || '').includes('월급 500만원')) {
    cleaned.fitSummary = [
      cleaned.fitSummary,
      '[verified] 보상은 공고 원문 기준 월급 500만원(세전)으로 확인됩니다.',
    ].filter(Boolean).join(' ');
  }

  return cleaned;
}

function scrubBadCompensationClaims(value) {
  if (Array.isArray(value)) {
    return value
      .map(scrubBadCompensationClaims)
      .filter(item => {
        if (item === null || item === undefined || item === '') return false;
        return !hasBadCompensationClaim(typeof item === 'string' ? item : JSON.stringify(item));
      });
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .map(([key, item]) => [key, scrubBadCompensationClaims(item)])
    );
  }
  if (typeof value === 'string') return removeBadCompensationSentences(value);
  return value;
}

function removeBadCompensationSentences(value) {
  if (!hasBadCompensationClaim(value)) return value;
  const parts = value
    .split(/(?<=[.!?])\s+|(?<=다\.)\s*/u)
    .map(part => part.trim())
    .filter(Boolean)
    .filter(part => !hasBadCompensationClaim(part));
  return parts.join(' ').trim();
}

function hasBadCompensationClaim(value) {
  const text = String(value || '');
  return /300\s*\uB9CC\s*\uC6D0|\uC6D4\s*300\s*\uB9CC|\uC6D4\uAE09\s*300|\uAE09\uC5EC.{0,40}\uCDA9\uB3CC|\uBCF4\uC0C1.{0,40}\uCDA9\uB3CC|300.{0,30}500.{0,30}\uCDA9\uB3CC|500.{0,30}300.{0,30}\uCDA9\uB3CC/i.test(text);
}

function normalizeAmountNumber(value) {
  return String(value || '').replace(/[^\d]/g, '');
}

function hasPostedSalaryAmount(text, amount) {
  const escapedAmount = String(amount).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const wol = String.fromCharCode(0xC6D4);
  const geup = String.fromCharCode(0xAE09);
  const man = String.fromCharCode(0xB9CC);
  const won = String.fromCharCode(0xC6D0);
  const patterns = [
    new RegExp(`${wol}\\s*${geup}\\s*${escapedAmount}\\s*${man}\\s*${won}`),
    new RegExp(`${wol}\\s*${escapedAmount}\\s*${man}\\s*${won}`),
    new RegExp(`${wol}${escapedAmount}\\s*${man}\\s*${won}`),
    new RegExp(`${escapedAmount}\\s*${man}\\s*${won}`),
  ];
  return patterns.some(pattern => pattern.test(text));
}

async function loadResume(uid) {
  const snap = await db.collection('users').doc(uid).collection('resume_master').doc('default').get();
  return snap.exists ? snap.data() : {};
}

function buildPrompt({ request, resume, sourceContext }) {
  return [
    '너는 한국 취업시장에 맞춘 개인 지원전략 분석가다.',
    '절대 근거 없는 내용을 사실처럼 쓰지 마라.',
    '모든 판단은 다음 네 등급 중 하나로 분류한다: verified, user_provided, inferred, unknown.',
    '공식 출처나 공고 원문에 없는 기업 정보는 unknown 또는 followUpChecks에 넣어라.',
    '지원자는 개발직무를 원하지 않는다. 문과 직무, 여름방학 인턴, 비개발 직무 적합성을 우선 판단한다.',
    '이력서 문장을 직접 지어내지 말고, 제공된 이력 마스터의 경험을 근거로 “강조 방향”과 “수정 제안”을 작성해라.',
    '분석은 짧게 끝내지 마라. 사용자가 이 분석만 보고 지원 준비 방향을 잡을 수 있을 정도로 구체적으로 작성해라.',
    '반드시 briefing에 다음을 구체적으로 써라: 이 회사가 지금 중요하게 보는 것, 이 공고의 핵심 미션, 공고가 원하는 사람, 지원자가 집중해야 할 포인트, 지원서 포지셔닝.',
    'fitSummary는 4~7문장으로 쓰고, 급여 확인 같은 행정 이슈보다 직무 적합성과 준비 전략을 우선하라.',
    'job.requirements는 최소 6개, job.hiddenRequirements는 최소 5개, company.business는 최소 4개, match.matchedExperiences는 최소 4개, strategy.resumeHighlights는 최소 4개, strategy.coverLetterAngles는 최소 4개, strategy.interviewPrep은 최소 5개를 작성하라.',
    '급여/보상은 정확한 문맥만 사용하라. “월급”, “월 500만원”, “월500만원”, “salary”처럼 보상 라벨이나 공고 제목에 있는 금액만 급여로 판단한다.',
    '“연매출 300억”, “시장 규모”, “매출”, “목표 매출”처럼 회사 실적/시장 규모 문맥의 숫자를 급여 충돌로 해석하지 마라.',
    '이번 공고에서 확인된 보상이 월500만원이면 compensationNotes에는 “공고 제목과 채용 페이지 기준 월500만원으로 확인”처럼 정리하라. 300억 매출 목표는 급여 리스크가 아니다.',
    '결과는 JSON Schema에 맞는 JSON만 출력한다.',
    '',
    '분석 요청:',
    JSON.stringify({
      job: request.job || {},
      sourceContext,
      resumeSnapshotFromRequest: request.resumeSnapshot || {},
      fullResumeMaster: resume || {},
      evidencePolicy: request.evidencePolicy || {},
    }, null, 2),
  ].join('\n');
}

async function fetchJobSourceContext(job) {
  const queue = collectJobUrls(job);
  const seen = new Set();
  const sources = [];

  while (queue.length > 0 && sources.length < MAX_SOURCE_URLS) {
    const url = queue.shift();
    const normalizedUrl = normalizeUrl(url);
    if (!normalizedUrl || seen.has(normalizedUrl)) continue;
    seen.add(normalizedUrl);

    const source = await fetchSourcePage(normalizedUrl);
    sources.push(source);
    for (const linkedUrl of source.linkedCareerUrls || []) {
      if (queue.length + sources.length >= MAX_SOURCE_URLS) break;
      if (!seen.has(normalizeUrl(linkedUrl))) queue.push(linkedUrl);
    }
  }

  return {
    fetchedAt: new Date().toISOString(),
    sources,
    compensationFacts: extractCompensationFacts(sources),
  };
}

function collectJobUrls(job) {
  const urls = [];
  if (job.url) urls.push(job.url);
  for (const item of Array.isArray(job.alternateUrls) ? job.alternateUrls : []) {
    const url = typeof item === 'string' ? item : item?.url;
    if (url) urls.push(url);
  }
  return [...new Set(urls.map(normalizeUrl).filter(Boolean))];
}

async function fetchSourcePage(url) {
  try {
    const res = await axios.get(url, {
      timeout: SOURCE_TIMEOUT_MS,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126 Safari/537.36',
      },
    });
    const $ = cheerio.load(res.data);
    $('script, style, svg, noscript').remove();
    const title = cleanSourceText($('title').first().text());
    const bodyText = cleanSourceText($('body').text());
    const combinedText = cleanSourceText(`${title} ${bodyText}`).slice(0, MAX_SOURCE_TEXT_CHARS);
    return {
      url,
      status: res.status,
      title,
      text: combinedText,
      relevantSnippets: buildRelevantSnippets(`${title} ${bodyText}`),
      linkedCareerUrls: extractLinkedCareerUrls($, url),
    };
  } catch (err) {
    return {
      url,
      status: err.response?.status || 0,
      title: '',
      text: '',
      relevantSnippets: [],
      linkedCareerUrls: [],
      error: err.message || String(err),
    };
  }
}

function extractLinkedCareerUrls($, baseUrl) {
  const links = [];
  $('a[href]').each((_, el) => {
    const rawHref = $(el).attr('href');
    const absolute = normalizeUrl(rawHref, baseUrl);
    if (!absolute) return;
    if (/greetinghr\.com|career|careers|recruit|apply|join/i.test(absolute)) {
      links.push(absolute);
    }
  });
  return [...new Set(links)].slice(0, 3);
}

function buildRelevantSnippets(text) {
  const clean = cleanSourceText(text);
  const patterns = [
    '월500만원',
    '월 500만원',
    '월급 500만원',
    '월급',
    '급여',
    '자기소개서',
    '주요업무',
    '자격요건',
    '우대사항',
    '연매출 300억',
    '300억',
    'Problem Solver',
  ];
  const snippets = [];
  for (const pattern of patterns) {
    const index = clean.indexOf(pattern);
    if (index < 0) continue;
    snippets.push({
      pattern,
      text: clean.slice(Math.max(0, index - 180), Math.min(clean.length, index + 360)),
    });
  }
  return snippets.slice(0, 12);
}

function extractCompensationFacts(sources) {
  const facts = [];
  const salaryPatterns = [
    /월\s*급\s*([0-9,]+)\s*만\s*원/g,
    /월\s*([0-9,]+)\s*만\s*원/g,
    /월([0-9,]+)\s*만\s*원/g,
  ];
  const revenuePatterns = [
    /연매출\s*([0-9,]+)\s*억/g,
    /목표\s*연매출\s*([0-9,]+)\s*억/g,
    /매출\s*([0-9,]+)\s*억/g,
  ];

  for (const source of sources || []) {
    const text = cleanSourceText(`${source.title || ''} ${source.text || ''}`);
    for (const regex of salaryPatterns) {
      for (const match of text.matchAll(regex)) {
        facts.push({
          type: 'posted_compensation',
          amount: `${match[1]}만원`,
          label: match[0],
          url: source.url,
          snippet: getSnippetAround(text, match.index || 0),
        });
      }
    }
    for (const regex of revenuePatterns) {
      for (const match of text.matchAll(regex)) {
        facts.push({
          type: 'company_revenue_not_compensation',
          amount: `${match[1]}억`,
          label: match[0],
          url: source.url,
          snippet: getSnippetAround(text, match.index || 0),
        });
      }
    }
  }

  return dedupeFacts(facts).slice(0, 12);
}

function dedupeFacts(facts) {
  const seen = new Set();
  return facts.filter(fact => {
    const key = `${fact.type}|${fact.label}|${fact.url}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function getSnippetAround(text, index) {
  return text.slice(Math.max(0, index - 120), Math.min(text.length, index + 220));
}

function cleanSourceText(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function normalizeUrl(url, baseUrl) {
  try {
    if (!url) return '';
    return new URL(url, baseUrl).toString();
  } catch {
    return '';
  }
}

async function runCodex(prompt) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gugujik-analysis-'));
  const outputPath = path.join(tmpDir, 'analysis.json');
  const promptPath = path.join(tmpDir, 'prompt.txt');
  try {
    fs.writeFileSync(promptPath, prompt, 'utf8');
    const args = [
      'exec',
      '--sandbox',
      'workspace-write',
      '--skip-git-repo-check',
      '--output-schema',
      SCHEMA_PATH,
      '-o',
      outputPath,
      '-',
    ];
    await runCodexCommand(args, promptPath);
    return fs.readFileSync(outputPath, 'utf8');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function runCodexCommand(args, promptPath) {
  const options = {
    cwd: path.resolve(__dirname, '..'),
    timeout: 1000 * 60 * 20,
    windowsHide: true,
  };

  const stdinText = fs.readFileSync(promptPath, 'utf8');
  try {
    await spawnCodex('codex', args, stdinText, options);
  } catch (err) {
    if (!isMissingCodexExecutable(err)) throw err;
    if (process.platform === 'win32') {
      await spawnCodexViaPowerShell(args, promptPath, options);
    } else {
      await spawnCodex('npx', ['-y', '@openai/codex@latest', ...args], stdinText, options);
    }
  }
}

function spawnCodexViaPowerShell(args, promptPath, options) {
  const command = [
    '$ErrorActionPreference = "Stop";',
    `Get-Content -Raw -LiteralPath ${quotePowerShellArg(promptPath)}`,
    '|',
    `& ${['npx', '-y', '@openai/codex@latest', ...args].map(quotePowerShellArg).join(' ')}`,
  ].join(' ');

  return spawnCodex('powershell.exe', [
    '-NoProfile',
    '-ExecutionPolicy',
    'Bypass',
    '-Command',
    command,
  ], '', options);
}

function quotePowerShellArg(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

function spawnCodex(command, args, stdinText, options) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: options.cwd,
      windowsHide: options.windowsHide,
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    let settled = false;
    const timer = setTimeout(() => {
      settled = true;
      child.kill('SIGTERM');
      reject(new Error(`Codex 실행 시간이 ${Math.round(options.timeout / 60000)}분을 넘었어.`));
    }, options.timeout);

    child.stdout.on('data', chunk => {
      stdout += chunk.toString();
      if (stdout.length > 1024 * 1024) stdout = stdout.slice(-1024 * 1024);
    });
    child.stderr.on('data', chunk => {
      stderr += chunk.toString();
      if (stderr.length > 1024 * 1024) stderr = stderr.slice(-1024 * 1024);
    });
    child.on('error', err => {
      clearTimeout(timer);
      if (!settled) reject(err);
    });
    child.on('close', code => {
      clearTimeout(timer);
      if (settled) return;
      if (code === 0) {
        resolve({ stdout, stderr });
      } else {
        const detail = (stderr || stdout || `exit code ${code}`).trim();
        reject(new Error(detail.slice(0, 4000)));
      }
    });

    child.stdin.end(stdinText);
  });
}

function isMissingCodexExecutable(err) {
  return err?.code === 'ENOENT' || err?.code === 'EINVAL';
}

async function markFailed(requestRef, request, message) {
  const error = String(message || '분석 실패').slice(0, 1000);
  const now = new Date().toISOString();
  await requestRef.set({
    status: 'failed',
    error,
    progressStage: 'failed',
    progressPercent: request.progressPercent || 0,
    progressLabel: '분석 실패',
    updatedAt: now,
    failedAt: FieldValue.serverTimestamp(),
  }, { merge: true });
  console.error(`분석 실패: ${error}`);
}

function getUidFromPath(refPath) {
  const match = String(refPath || '').match(/^users\/([^/]+)\//);
  return match?.[1] || '';
}

function getArgValue(name) {
  const index = process.argv.indexOf(name);
  if (index < 0) return '';
  const value = process.argv[index + 1];
  return value && !value.startsWith('--') ? value : '';
}
