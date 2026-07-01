import { useEffect, useRef, useState } from 'react';
import { SOURCE_LABELS as SOURCE_NAMES } from '../jobOptions';
import { getCompanyBadges, getDisplayCompanyName } from '../companyClassifier';

export default ApplicationTracker;

function ApplicationTracker({
  job,
  statuses,
  onChange,
  onUploadAttachment,
  uploadState,
  onOpenAttachment,
  onRequestSnapshot,
  onOpenSnapshot,
  analysis,
  analysisRequest,
  onRequestAnalysis,
}) {
  const status = job.applicationStatus || 'watching';
  const showPlannedDate = status === 'planned';
  const showAppliedDate = ['applied', 'interview', 'rejected', 'accepted'].includes(status);
  const showRejectedDate = status === 'rejected';
  const showInterviewRounds = status === 'interview';
  const interviewRounds = normalizeInterviewRounds(job.interviewRounds);

  return (
    <div className="border-t border-gray-100 px-4 py-3 space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs text-gray-500">
          <span className="mb-1 block font-medium text-gray-500">상태</span>
          <select
            value={status}
            onChange={event => onChange({ applicationStatus: event.target.value })}
            className="w-full rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-xs text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-300"
          >
            {statuses.map(option => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>

        {showPlannedDate && (
          <DateField
            label="지원 예정일"
            value={job.plannedDate || ''}
            onChange={value => onChange({ plannedDate: value })}
          />
        )}
        {showAppliedDate && (
          <DateField
            label="지원일"
            value={job.appliedDate || ''}
            onChange={value => onChange({ appliedDate: value })}
          />
        )}
        <DateField
          label="결과 예정일"
          value={job.resultDate || ''}
          onChange={value => onChange({ resultDate: value })}
        />
        {showRejectedDate && (
          <DateField
            label="탈락 확인일"
            value={job.rejectedDate || ''}
            onChange={value => onChange({ rejectedDate: value })}
          />
        )}
      </div>

      <ApplicationTimeline job={job} status={status} rounds={interviewRounds} />

      {showInterviewRounds && (
        <InterviewRoundsPanel
          rounds={interviewRounds}
          onChange={rounds => onChange({ interviewRounds: rounds })}
        />
      )}

      <InterviewPrepPanel
        prep={normalizeInterviewPrep(job.interviewPrep)}
        onChange={interviewPrep => onChange({ interviewPrep })}
      />

      <DebouncedMemoInput
        value={job.applicationMemo || ''}
        onCommit={value => onChange({ applicationMemo: value })}
      />

      <SnapshotPanel
        job={job}
        onRequestSnapshot={onRequestSnapshot}
        onOpenSnapshot={onOpenSnapshot}
      />

      <CompanyResearchPanel job={job} />

      <AnalysisPanel
        job={job}
        analysis={analysis}
        request={analysisRequest}
        onRequestAnalysis={onRequestAnalysis}
      />

      <AttachmentPanel
        attachments={Array.isArray(job.attachments) ? job.attachments : []}
        onUpload={onUploadAttachment}
        uploadState={uploadState}
        onOpenAttachment={onOpenAttachment}
      />
    </div>
  );
}

function DebouncedMemoInput({ value, onCommit }) {
  const [draft, setDraft] = useState(value || '');
  const timerRef = useRef(null);
  const committedRef = useRef(value || '');

  useEffect(() => {
    const nextValue = value || '';
    if (nextValue !== committedRef.current) {
      committedRef.current = nextValue;
      setDraft(nextValue);
    }
  }, [value]);

  useEffect(() => () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
  }, []);

  function commit(nextValue) {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = null;
    if (nextValue === committedRef.current) return;
    committedRef.current = nextValue;
    onCommit?.(nextValue);
  }

  function handleChange(event) {
    const nextValue = event.target.value;
    setDraft(nextValue);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => commit(nextValue), 600);
  }

  return (
    <input
      value={draft}
      onChange={handleChange}
      onBlur={() => commit(draft)}
      placeholder="메모"
      className="w-full rounded-lg border border-gray-200 px-2 py-1.5 text-xs text-gray-700 placeholder:text-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-300"
    />
  );
}

function SnapshotPanel({ job, onRequestSnapshot, onOpenSnapshot }) {
  const snapshot = job.pageSnapshot || {};
  const status = snapshot.status || 'empty';
  const hasSourceUrl = Boolean(getPrimaryJobUrl(job));
  const canOpen = status === 'ready' && (snapshot.url || snapshot.storagePath || snapshot.blobId);
  const isWaiting = status === 'queued' || status === 'processing';

  return (
    <details className="rounded-lg border border-gray-100 bg-gray-50 px-3 py-2">
      <summary className="cursor-pointer text-xs font-medium text-gray-600">공고 스냅샷</summary>
      <div className="mt-2 space-y-3 text-xs text-gray-500">
        <div className="rounded-md border border-gray-100 bg-white p-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-medium text-gray-700">페이지 이미지</p>
              <p className="mt-0.5 text-gray-400">{getSnapshotStatusLabel(status)}</p>
            </div>
            {canOpen ? (
              <button
                type="button"
                onClick={() => onOpenSnapshot?.(job)}
                className="rounded-md bg-gray-900 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-gray-800"
              >
                이미지 보기
              </button>
            ) : hasSourceUrl ? (
              <button
                type="button"
                onClick={() => onRequestSnapshot?.(job)}
                disabled={isWaiting}
                className="rounded-md border border-gray-200 px-2.5 py-1 text-[11px] text-gray-600 hover:bg-gray-50 disabled:cursor-not-allowed disabled:text-gray-300"
              >
                {isWaiting ? '준비 중' : '스냅샷 만들기'}
              </button>
            ) : (
              <span className="rounded-md border border-gray-200 px-2.5 py-1 text-[11px] text-gray-400">
                링크 없음
              </span>
            )}
          </div>
          {snapshot.error && (
            <p className="mt-2 text-[11px] text-red-500">{snapshot.error}</p>
          )}
        </div>

        <div>
          <p className="font-medium text-gray-700">{job.title}</p>
          <p>{getDisplayCompanyName(job)} · {job.location || '위치 미정'} · {job.employmentType || '고용형태 미정'}</p>
          {job.deadline && <p>마감: {job.deadline}</p>}
          {job.description && (
            <p className="line-clamp-4 whitespace-pre-line">{job.description}</p>
          )}
        </div>
      </div>
    </details>
  );
}

function CompanyResearchPanel({ job }) {
  const company = getDisplayCompanyName(job);
  const badges = getCompanyBadges(job);
  const researchLinks = getCompanyResearchLinks(company, job);

  return (
    <details className="rounded-lg border border-gray-100 bg-white px-3 py-2">
      <summary className="cursor-pointer text-xs font-medium text-gray-600">회사 조사 카드</summary>
      <div className="mt-2 space-y-2 text-xs text-gray-500">
        <div>
          <p className="font-medium text-gray-800">{company}</p>
          <div className="mt-1 flex flex-wrap gap-1">
            {badges.map(badge => (
              <span key={badge.id} className={`rounded-md border px-1.5 py-0.5 text-[11px] ${badge.color}`}>
                {badge.label}
              </span>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-1">
          {researchLinks.map(link => (
            <a
              key={link.label}
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              className={`rounded-md px-2 py-1 hover:bg-gray-200 ${
                link.primary ? 'bg-blue-50 text-blue-700' : 'bg-gray-100 text-gray-600'
              }`}
            >
              {link.label}
            </a>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-1 text-gray-400">
          <span>업종/서비스</span>
          <span>최근 이슈</span>
          <span>지원동기</span>
          <span>면접 질문</span>
        </div>
      </div>
    </details>
  );
}

function AnalysisPanel({ job, analysis, request, onRequestAnalysis }) {
  const [expanded, setExpanded] = useState(false);
  const status = analysis?.status || request?.status || 'empty';
  const evidenceCount = Array.isArray(analysis?.evidence) ? analysis.evidence.length : 0;
  const unknownCount = countUnknownItems(analysis);
  const canRequest = !['queued', 'processing'].includes(status);
  const progress = getAnalysisProgress(status, request, analysis);
  const hasDetailedAnalysis = Boolean(analysis && status === 'ready');

  return (
    <details className="rounded-lg border border-gray-100 bg-white px-3 py-2">
      <summary className="cursor-pointer text-xs font-medium text-gray-600">정밀 분석</summary>
      <div className="mt-2 space-y-2 text-xs text-gray-500">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-gray-100 bg-gray-50 p-2">
          <div>
            <p className="font-medium text-gray-800">{getAnalysisStatusLabel(status)}</p>
            <p className="mt-0.5 text-gray-400">근거 {evidenceCount}개 · 확인필요 {unknownCount}개</p>
          </div>
          <button
            type="button"
            onClick={() => onRequestAnalysis?.(job)}
            disabled={!canRequest}
            className="rounded-md bg-gray-900 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-gray-800 disabled:cursor-not-allowed disabled:bg-gray-200"
          >
            {canRequest ? '분석 요청' : '분석 중'}
          </button>
        </div>

        <div data-testid="analysis-progress" className="rounded-md border border-gray-100 bg-white p-2">
          <div className="mb-1 flex items-center justify-between gap-2">
            <p className="font-medium text-gray-700">{progress.label}</p>
            <span className={`text-[11px] font-semibold ${progress.color}`}>{progress.percent}%</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-gray-100">
            <div
              className={`h-full rounded-full transition-all ${progress.barColor}`}
              style={{ width: `${progress.percent}%` }}
            />
          </div>
          {progress.help && (
            <p className="mt-1 text-[11px] text-gray-400">{progress.help}</p>
          )}
          {request?.error && (
            <p className="mt-1 text-[11px] text-red-500">{request.error}</p>
          )}
        </div>

        {analysis?.fitSummary && (
          <div className="rounded-md border border-blue-100 bg-blue-50 p-2 text-blue-900">
            <p className="font-medium">요약</p>
            <p className="mt-1 whitespace-pre-line">{analysis.fitSummary}</p>
          </div>
        )}

        {hasDetailedAnalysis && (
          <button
            type="button"
            onClick={() => setExpanded(prev => !prev)}
            className="w-full rounded-md border border-gray-200 bg-white px-3 py-2 text-left text-xs font-medium text-gray-700 hover:bg-gray-50"
          >
            {expanded ? '자세히 닫기' : '자세히 보기'}
          </button>
        )}

        {expanded && (
          <>
            <AnalysisBriefing briefing={analysis?.briefing} />

            {analysis?.job && (
              <AnalysisSection title="이 공고가 원하는 것">
                {analysis.job.summary && <p className="whitespace-pre-line text-gray-600">{analysis.job.summary}</p>}
                <AnalysisList title="명시된 요구" items={analysis.job.requirements} />
                <AnalysisList title="숨은 평가 포인트" items={analysis.job.hiddenRequirements} tone="amber" />
                {analysis.job.internshipFit && (
                  <div className="rounded-md bg-gray-50 px-2 py-1.5">
                    <p className="font-medium text-gray-700">인턴 적합성</p>
                    <p className="mt-1 whitespace-pre-line text-gray-600">{analysis.job.internshipFit}</p>
                  </div>
                )}
              </AnalysisSection>
            )}

            {analysis?.company && (
              <AnalysisSection title="이 회사에서 중요한 것">
                {analysis.company.summary && <p className="whitespace-pre-line text-gray-600">{analysis.company.summary}</p>}
                <AnalysisList title="사업/성장 맥락" items={analysis.company.business} />
                <AnalysisList title="최근 확인 포인트" items={analysis.company.recentIssues} />
                <AnalysisList title="문화 체크" items={analysis.company.cultureChecks} />
              </AnalysisSection>
            )}

            {analysis?.match && (
              <AnalysisSection title="나와의 매칭">
                <ScoreBars scores={analysis.match.scores} />
                <AnalysisList title="왜 나에게 괜찮은 공고인지" items={analysis.match.whyGoodForUser} />
                <MatchedExperiences items={analysis.match.matchedExperiences} />
                <AnalysisList title="부족하거나 확인할 점" items={analysis.match.gaps} tone="amber" />
              </AnalysisSection>
            )}

            {analysis?.strategy && (
              <AnalysisSection title="지원 전략">
                <ResumeHighlights items={analysis.strategy.resumeHighlights} />
                <AnalysisList title="자소서 각도" items={analysis.strategy.coverLetterAngles} tone="blue" />
                <AnalysisList title="면접 준비" items={analysis.strategy.interviewPrep} tone="indigo" />
                <AnalysisList title="지원 전 체크" items={analysis.strategy.beforeApplyChecklist} tone="amber" />
              </AnalysisSection>
            )}

            <AnalysisList title="리스크" items={analysis?.risks} tone="red" framed />
            <AnalysisList title="추가 확인" items={analysis?.followUpChecks} tone="amber" framed />
            <EvidenceList items={analysis?.evidence} />
          </>
        )}

        {analysis?.updatedAt && (
          <p className="text-[11px] text-gray-400">마지막 분석: {formatAnalysisDate(analysis.updatedAt)}</p>
        )}
      </div>
    </details>
  );
}

function AnalysisBriefing({ briefing }) {
  if (!briefing) return null;

  return (
    <AnalysisSection title="핵심 브리핑">
      {briefing.applicationPositioning && (
        <div className="rounded-md border border-blue-100 bg-blue-50 px-2 py-1.5 text-blue-900">
          <p className="font-medium">지원 포지셔닝</p>
          <p className="mt-1 whitespace-pre-line">{briefing.applicationPositioning}</p>
        </div>
      )}
      {briefing.roleMission && (
        <div className="rounded-md bg-gray-50 px-2 py-1.5">
          <p className="font-medium text-gray-700">역할의 핵심 미션</p>
          <p className="mt-1 whitespace-pre-line text-gray-600">{briefing.roleMission}</p>
        </div>
      )}
      <AnalysisList title="회사가 지금 중요하게 보는 것" items={briefing.companyPriorities} />
      <AnalysisList title="공고가 원하는 사람" items={briefing.whatTheyWant} />
      <FocusAreas items={briefing.userFocusAreas} />
      <AnalysisList title="보상/조건 확인" items={briefing.compensationNotes} tone="amber" />
    </AnalysisSection>
  );
}

function AnalysisSection({ title, children }) {
  return (
    <div className="rounded-md border border-gray-100 bg-white p-2">
      <p className="mb-2 font-semibold text-gray-800">{title}</p>
      <div className="space-y-2">{children}</div>
    </div>
  );
}

function AnalysisList({ title, items, tone = 'gray', framed = false }) {
  const list = asArray(items);
  if (list.length === 0) return null;
  const toneClass = {
    gray: 'bg-gray-50 text-gray-600',
    blue: 'bg-blue-50 text-blue-900',
    indigo: 'bg-indigo-50 text-indigo-900',
    amber: 'bg-amber-50 text-amber-900',
    red: 'bg-red-50 text-red-800',
  }[tone] || 'bg-gray-50 text-gray-600';

  const content = (
    <>
      {title && <p className="font-medium text-gray-700">{title}</p>}
      <ul className="mt-1 space-y-1">
        {list.map((item, index) => (
          <li key={`${title || 'item'}-${index}`} className={`rounded-md px-2 py-1.5 ${toneClass}`}>
            {formatAnalysisItem(item)}
          </li>
        ))}
      </ul>
    </>
  );

  if (!framed) return <div>{content}</div>;
  return (
    <div className="rounded-md border border-gray-100 bg-white p-2">
      {content}
    </div>
  );
}

function FocusAreas({ items }) {
  const list = asArray(items);
  if (list.length === 0) return null;
  return (
    <div>
      <p className="font-medium text-gray-700">내가 집중할 부분</p>
      <div className="mt-1 space-y-1">
        {list.map((item, index) => (
          <div key={`${item.title || index}`} className="rounded-md bg-emerald-50 px-2 py-1.5 text-emerald-950">
            <p className="font-medium">{item.title || `집중 포인트 ${index + 1}`}</p>
            {item.whyItMatters && <p className="mt-0.5">{item.whyItMatters}</p>}
            {item.howToShow && <p className="mt-0.5 text-emerald-800">보여주는 법: {item.howToShow}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}

function ScoreBars({ scores }) {
  if (!scores || typeof scores !== 'object') return null;
  const labels = {
    roleFit: '직무 적합',
    companyFit: '회사 적합',
    applicationChance: '지원 가능성',
    growth: '성장 기대',
    risk: '리스크',
  };
  return (
    <div className="grid grid-cols-1 gap-1.5">
      {Object.entries(labels).map(([key, label]) => {
        const value = clampPercent(scores[key]);
        return (
          <div key={key}>
            <div className="mb-0.5 flex items-center justify-between text-[11px]">
              <span className="text-gray-500">{label}</span>
              <span className="font-medium text-gray-700">{value}</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-gray-100">
              <div
                className={`h-full rounded-full ${key === 'risk' ? 'bg-red-400' : 'bg-blue-500'}`}
                style={{ width: `${value}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function MatchedExperiences({ items }) {
  const list = asArray(items);
  if (list.length === 0) return null;
  return (
    <div>
      <p className="font-medium text-gray-700">연결할 내 경험</p>
      <div className="mt-1 space-y-1">
        {list.map((item, index) => (
          <div key={`${item.experienceTitle || index}`} className="rounded-md bg-gray-50 px-2 py-1.5 text-gray-600">
            <p className="font-medium text-gray-800">{item.experienceTitle || `경험 ${index + 1}`}</p>
            {item.why && <p className="mt-0.5">{item.why}</p>}
            {item.suggestedUse && <p className="mt-0.5 text-gray-500">활용: {item.suggestedUse}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}

function ResumeHighlights({ items }) {
  const list = asArray(items);
  if (list.length === 0) return null;
  return (
    <div>
      <p className="font-medium text-gray-700">이력서 강조 포인트</p>
      <div className="mt-1 space-y-1">
        {list.map((item, index) => (
          <div key={`${item.title || index}`} className="rounded-md bg-gray-50 px-2 py-1.5 text-gray-600">
            <p className="font-medium text-gray-800">{item.title || `포인트 ${index + 1}`}</p>
            {item.reason && <p className="mt-0.5">{item.reason}</p>}
            {item.suggestedWording && <p className="mt-0.5 text-gray-500">문장 방향: {item.suggestedWording}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}

function EvidenceList({ items }) {
  const list = asArray(items);
  if (list.length === 0) return null;
  return (
    <details className="rounded-md border border-gray-100 bg-white p-2">
      <summary className="cursor-pointer font-medium text-gray-700">근거 보기</summary>
      <div className="mt-2 space-y-1">
        {list.map((item, index) => (
          <a
            key={`${item.label || index}-${item.url || ''}`}
            href={item.url && item.url !== 'provided_in_request' ? item.url : undefined}
            target="_blank"
            rel="noopener noreferrer"
            className="block rounded-md bg-gray-50 px-2 py-1.5 text-gray-600 hover:bg-gray-100"
          >
            <span className="font-medium text-gray-800">{item.label || `근거 ${index + 1}`}</span>
            {item.sourceType && <span className="ml-1 text-[11px] text-gray-400">{item.sourceType}</span>}
            {item.quoteOrFact && <span className="mt-0.5 block">{item.quoteOrFact}</span>}
          </a>
        ))}
      </div>
    </details>
  );
}

function asArray(items) {
  return Array.isArray(items) ? items.filter(Boolean) : [];
}

function formatAnalysisItem(item) {
  if (typeof item === 'string') return item;
  if (!item || typeof item !== 'object') return String(item || '');
  return item.title || item.reason || item.suggestedWording || item.why || JSON.stringify(item);
}

function AttachmentPanel({ attachments, onUpload, uploadState, onOpenAttachment }) {
  return (
    <div className="rounded-lg border border-gray-100 bg-white px-3 py-2">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-gray-600">지원서 파일</p>
        <label className="cursor-pointer rounded-md border border-gray-200 px-2 py-1 text-[11px] text-gray-500 hover:bg-gray-50">
          첨부
          <input
            type="file"
            accept=".pdf,.doc,.docx,.hwp,.hwpx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            className="hidden"
            onChange={event => {
              const file = event.target.files?.[0];
              if (file) onUpload?.(file);
              event.target.value = '';
            }}
          />
        </label>
      </div>
      {attachments.length === 0 ? (
        <p className="text-xs text-gray-400">첨부한 파일 없음</p>
      ) : (
        <div className="space-y-1">
          {attachments.map(file => (
            <button
              type="button"
              key={`${file.url || file.storagePath || file.blobId}-${file.uploadedAt}`}
              onClick={() => onOpenAttachment?.(file)}
              className="block w-full truncate text-left text-xs text-blue-600 hover:underline"
            >
              {file.name}
            </button>
          ))}
        </div>
      )}
      {uploadState && (
        <div className="mt-2 rounded-md bg-gray-50 p-2">
          <div className="mb-1 flex items-center justify-between gap-2 text-[11px]">
            <span className="truncate text-gray-500">{uploadState.fileName || '파일'}</span>
            <span className={uploadState.status === 'error' ? 'text-red-500' : 'text-gray-500'}>
              {uploadState.status === 'error' ? '실패' : `${uploadState.percent || 0}%`}
            </span>
          </div>
          {uploadState.status !== 'error' && (
            <div className="h-1.5 overflow-hidden rounded-full bg-gray-200">
              <div
                className="h-full rounded-full bg-blue-500 transition-all"
                style={{ width: `${Math.max(0, Math.min(100, uploadState.percent || 0))}%` }}
              />
            </div>
          )}
          <p className={`mt-1 text-[11px] ${uploadState.status === 'error' ? 'text-red-500' : 'text-gray-400'}`}>
            {uploadState.message}
          </p>
        </div>
      )}
    </div>
  );
}

function getAnalysisStatusLabel(status) {
  const map = {
    empty: '아직 분석 전',
    queued: '분석 대기 중',
    processing: '분석 중',
    ready: '분석 완료',
    failed: '분석 실패',
  };
  return map[status] || '상태 확인 중';
}

function getAnalysisProgress(status, request, analysis) {
  if (status === 'ready') {
    return {
      percent: 100,
      label: '분석 결과 저장 완료',
      help: '아래에서 추천 이유와 이력서 강조 포인트를 확인하면 돼.',
      color: 'text-emerald-600',
      barColor: 'bg-emerald-500',
    };
  }

  if (status === 'failed') {
    return {
      percent: clampPercent(request?.progressPercent || analysis?.progressPercent || 0),
      label: '분석 실패',
      help: '다시 분석 요청을 누르면 새 요청으로 재시도할 수 있어.',
      color: 'text-red-500',
      barColor: 'bg-red-400',
    };
  }

  const rawPercent = request?.progressPercent ?? analysis?.progressPercent;
  const percent = clampPercent(rawPercent ?? (status === 'processing' ? 45 : status === 'queued' ? 8 : 0));
  const fallbackLabel = status === 'processing'
    ? 'Codex가 공고와 이력 자료를 분석하는 중이야.'
    : status === 'queued'
      ? '분석 요청을 저장했어. 로컬 Codex 에이전트 실행을 기다리는 중이야.'
      : '분석 요청 전';

  return {
    percent,
    label: request?.progressLabel || analysis?.progressLabel || fallbackLabel,
    help: status === 'queued'
      ? '지금은 대기열에 들어간 상태야. PC에서 로컬 분석 에이전트가 실행되면 Codex 분석이 시작돼.'
      : status === 'processing'
        ? '이 단계부터 실제 codex exec가 결과를 만들고 있어. 보통 몇 분 걸릴 수 있어.'
        : '분석 요청을 누르면 Firebase에 요청을 넣고, 로컬 Codex 에이전트가 가져가서 처리해.',
    color: status === 'processing' ? 'text-blue-600' : 'text-gray-500',
    barColor: status === 'processing' ? 'bg-blue-500' : 'bg-gray-400',
  };
}

function clampPercent(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.max(0, Math.min(100, Math.round(number)));
}

function countUnknownItems(analysis) {
  if (!analysis || typeof analysis !== 'object') return 0;
  const buckets = [
    analysis.unknowns,
    analysis.risks,
    analysis.followUpChecks,
    analysis.company?.unknowns,
    analysis.job?.unknowns,
  ];
  return buckets.reduce((sum, items) => sum + (Array.isArray(items) ? items.length : 0), 0);
}

function formatAnalysisDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value || '');
  return date.toLocaleDateString('ko-KR', { month: 'short', day: 'numeric' });
}

function ApplicationTimeline({ job, status, rounds }) {
  const steps = buildApplicationTimeline(job, status, rounds);

  return (
    <div className="rounded-lg border border-gray-100 bg-white px-3 py-2">
      <p className="mb-2 text-xs font-medium text-gray-600">지원 단계</p>
      <div className="flex gap-1 overflow-x-auto pb-1">
        {steps.map(step => (
          <div
            key={step.id}
            className={`shrink-0 rounded-md border px-2 py-1 text-[11px] ${
              step.active
                ? 'border-gray-900 bg-gray-900 text-white'
                : step.done
                  ? 'border-blue-100 bg-blue-50 text-blue-700'
                  : 'border-gray-100 bg-gray-50 text-gray-400'
            }`}
            title={step.date || step.label}
          >
            <span className="font-medium">{step.label}</span>
            {step.date && <span className="ml-1 opacity-80">{formatShortDate(step.date)}</span>}
          </div>
        ))}
      </div>
    </div>
  );
}

function InterviewPrepPanel({ prep, onChange }) {
  function updateField(field, value) {
    onChange({ ...prep, [field]: value });
  }

  return (
    <details className="rounded-lg border border-indigo-100 bg-indigo-50/40 px-3 py-2">
      <summary className="cursor-pointer text-xs font-medium text-indigo-700">면접 준비 카드</summary>
      <div className="mt-2 grid grid-cols-1 gap-2">
        <TextAreaField
          label="회사/사업/최근 이슈"
          value={prep.companyResearch}
          placeholder="서비스, 매출/사업, 최근 뉴스, 경쟁사, 내가 인상 깊게 본 점"
          onChange={value => updateField('companyResearch', value)}
        />
        <TextAreaField
          label="직무 이해와 내가 맞는 이유"
          value={prep.roleFit}
          placeholder="이 포지션이 하는 일, 필요한 역량, 내 경험과 연결되는 지점"
          onChange={value => updateField('roleFit', value)}
        />
        <TextAreaField
          label="내 경험/성과 정리"
          value={prep.answerStories}
          placeholder="상황-행동-결과 중심으로 말할 경험, 숫자 성과, 배운 점"
          onChange={value => updateField('answerStories', value)}
        />
        <TextAreaField
          label="예상 질문과 답변"
          value={prep.expectedQuestions}
          placeholder="지원동기, 강점/약점, 갈등 경험, 실패 경험, 직무 질문"
          onChange={value => updateField('expectedQuestions', value)}
        />
        <TextAreaField
          label="내가 물어볼 질문"
          value={prep.questionsToAsk}
          placeholder="팀 구조, 인턴 업무 범위, 평가 기준, 협업 방식, 전환 가능성"
          onChange={value => updateField('questionsToAsk', value)}
        />
        <TextAreaField
          label="준비 기록"
          value={prep.preparationLog}
          placeholder="준비한 것, 아직 부족한 것, 면접 전 다시 볼 체크포인트"
          onChange={value => updateField('preparationLog', value)}
        />
      </div>
    </details>
  );
}

function InterviewRoundsPanel({ rounds, onChange }) {
  const normalized = normalizeInterviewRounds(rounds);

  function updateRoundDate(index, date) {
    onChange(normalized.map((round, roundIndex) => (
      roundIndex === index ? { ...round, date } : round
    )));
  }

  function updateRoundField(index, field, value) {
    onChange(normalized.map((round, roundIndex) => (
      roundIndex === index ? { ...round, [field]: value } : round
    )));
  }

  function updateReviewField(index, field, value) {
    onChange(normalized.map((round, roundIndex) => (
      roundIndex === index
        ? { ...round, review: { ...round.review, [field]: value } }
        : round
    )));
  }

  function addRound() {
    onChange([
      ...normalized,
      createInterviewRound(normalized.length),
    ]);
  }

  function removeRound(index) {
    if (normalized.length <= 1) return;
    onChange(
      normalized
        .filter((_, roundIndex) => roundIndex !== index)
        .map((round, roundIndex) => ({ ...round, label: `${roundIndex + 1}차 면접` }))
    );
  }

  return (
    <div className="rounded-lg border border-violet-100 bg-violet-50/40 px-3 py-2">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-violet-700">면접 일정</p>
        <button
          type="button"
          onClick={addRound}
          className="rounded-md border border-violet-200 bg-white px-2 py-1 text-[11px] text-violet-700 hover:bg-violet-50"
        >
          면접 추가
        </button>
      </div>
      <div className="space-y-2">
        {normalized.map((round, index) => (
          <div key={`${round.label}-${index}`} className="rounded-md border border-violet-100 bg-white p-2">
            <div className="grid grid-cols-[1fr_auto] items-end gap-2">
              <DateField
                label={round.label || `${index + 1}차 면접`}
                value={round.date || ''}
                onChange={date => updateRoundDate(index, date)}
              />
              <button
                type="button"
                onClick={() => removeRound(index)}
                disabled={normalized.length <= 1}
                className="mb-0.5 rounded-md border border-gray-200 bg-white px-2 py-1.5 text-[11px] text-gray-400 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                삭제
              </button>
            </div>
            <input
              value={round.memo || ''}
              onChange={event => updateRoundField(index, 'memo', event.target.value)}
              placeholder="면접 전 확인할 메모"
              className="mt-2 w-full rounded-md border border-gray-100 px-2 py-1.5 text-xs text-gray-700 placeholder:text-gray-300 focus:outline-none focus:ring-2 focus:ring-violet-200"
            />
            <details className="mt-2">
              <summary className="cursor-pointer text-[11px] font-medium text-violet-700">면접 후기 기록</summary>
              <div className="mt-2 grid grid-cols-1 gap-2">
                <label className="text-xs text-gray-500">
                  <span className="mb-1 block font-medium text-gray-500">체감 결과</span>
                  <select
                    value={round.review.outcomeFeeling || ''}
                    onChange={event => updateReviewField(index, 'outcomeFeeling', event.target.value)}
                    className="w-full rounded-md border border-gray-100 bg-white px-2 py-1.5 text-xs text-gray-700 focus:outline-none focus:ring-2 focus:ring-violet-200"
                  >
                    <option value="">선택 안 함</option>
                    <option value="good">좋았음</option>
                    <option value="neutral">보통</option>
                    <option value="bad">아쉬움</option>
                  </select>
                </label>
                <TextAreaField
                  label="실제 질문"
                  value={round.review.questionsAsked}
                  placeholder="기억나는 질문을 그대로 적기"
                  onChange={value => updateReviewField(index, 'questionsAsked', value)}
                />
                <TextAreaField
                  label="내 답변/반응"
                  value={round.review.myAnswers}
                  placeholder="어떻게 답했는지, 막혔던 부분, 추가로 말했어야 할 내용"
                  onChange={value => updateReviewField(index, 'myAnswers', value)}
                />
                <TextAreaField
                  label="면접 분위기/면접관 반응"
                  value={round.review.atmosphere}
                  placeholder="분위기, 꼬리질문, 면접관이 관심 보인 포인트"
                  onChange={value => updateReviewField(index, 'atmosphere', value)}
                />
                <TextAreaField
                  label="잘한 점"
                  value={round.review.wentWell}
                  placeholder="다음 면접에도 유지할 답변/태도/자료"
                  onChange={value => updateReviewField(index, 'wentWell', value)}
                />
                <TextAreaField
                  label="보완할 점"
                  value={round.review.toImprove}
                  placeholder="답변 보강, 회사 조사, 숫자 근거, 말 줄이기 등"
                  onChange={value => updateReviewField(index, 'toImprove', value)}
                />
                <TextAreaField
                  label="다음 액션"
                  value={round.review.nextAction}
                  placeholder="감사 메일, 추가 자료 준비, 2차 대비 질문, 결과 확인일"
                  onChange={value => updateReviewField(index, 'nextAction', value)}
                />
              </div>
            </details>
          </div>
        ))}
      </div>
    </div>
  );
}

function DateField({ label, value, onChange }) {
  return (
    <label className="text-xs text-gray-500">
      <span className="mb-1 block font-medium text-gray-500">{label}</span>
      <input
        type="date"
        value={value}
        onChange={event => onChange(event.target.value)}
        className="w-full rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-xs text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-300"
      />
    </label>
  );
}

function TextAreaField({ label, value, placeholder, onChange }) {
  return (
    <label className="text-xs text-gray-500">
      <span className="mb-1 block font-medium text-gray-500">{label}</span>
      <textarea
        value={value || ''}
        placeholder={placeholder}
        onChange={event => onChange(event.target.value)}
        rows={3}
        className="w-full resize-y rounded-md border border-gray-100 bg-white px-2 py-1.5 text-xs text-gray-700 placeholder:text-gray-300 focus:outline-none focus:ring-2 focus:ring-indigo-200"
      />
    </label>
  );
}

function normalizeInterviewRounds(rounds) {
  const source = Array.isArray(rounds) && rounds.length > 0
    ? rounds
    : [createInterviewRound(0)];

  return source.map((round, index) => ({
    label: round?.label || `${index + 1}차 면접`,
    date: round?.date || '',
    memo: round?.memo || '',
    review: {
      outcomeFeeling: round?.review?.outcomeFeeling || '',
      questionsAsked: round?.review?.questionsAsked || '',
      myAnswers: round?.review?.myAnswers || '',
      atmosphere: round?.review?.atmosphere || '',
      wentWell: round?.review?.wentWell || '',
      toImprove: round?.review?.toImprove || '',
      nextAction: round?.review?.nextAction || '',
    },
  }));
}

function createInterviewRound(index) {
  return {
    label: `${index + 1}차 면접`,
    date: '',
    memo: '',
    review: {
      outcomeFeeling: '',
      questionsAsked: '',
      myAnswers: '',
      atmosphere: '',
      wentWell: '',
      toImprove: '',
      nextAction: '',
    },
  };
}

function normalizeInterviewPrep(prep) {
  return {
    companyResearch: prep?.companyResearch || '',
    roleFit: prep?.roleFit || '',
    answerStories: prep?.answerStories || '',
    expectedQuestions: prep?.expectedQuestions || '',
    questionsToAsk: prep?.questionsToAsk || '',
    preparationLog: prep?.preparationLog || '',
  };
}

function buildApplicationTimeline(job, status, rounds) {
  const active = status || 'watching';
  const steps = [
    { id: 'watching', label: '저장', date: job.savedAt, done: true, active: active === 'watching' },
    { id: 'planned', label: '지원예정', date: job.plannedDate, done: Boolean(job.plannedDate) || ['planned', 'applied', 'interview', 'rejected', 'accepted'].includes(active), active: active === 'planned' },
    { id: 'applied', label: '지원완료', date: job.appliedDate, done: Boolean(job.appliedDate) || ['applied', 'interview', 'rejected', 'accepted'].includes(active), active: active === 'applied' },
    ...normalizeInterviewRounds(rounds)
      .filter(round => round.date || active === 'interview')
      .map((round, index) => ({
        id: `interview-${index}`,
        label: round.label,
        date: round.date,
        done: Boolean(round.date),
        active: active === 'interview' && index === 0,
      })),
    { id: 'result', label: '결과', date: job.resultDate || job.rejectedDate, done: ['rejected', 'accepted'].includes(active), active: ['rejected', 'accepted'].includes(active) },
  ];

  return steps;
}

function formatShortDate(value) {
  if (!value) return '';
  const parts = String(value).match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (parts) return `${Number(parts[2])}/${Number(parts[3])}`;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getMonth() + 1}/${date.getDate()}`;
}

function getSnapshotStatusLabel(status) {
  if (status === 'ready') return '저장된 전체 페이지 이미지가 있어요.';
  if (status === 'processing') return 'PC에서 공고 페이지를 캡처하는 중이에요.';
  if (status === 'queued') return '오늘 저장한 공고들과 함께 캡처 대기 중이에요.';
  if (status === 'failed') return '캡처에 실패했어요. 다시 만들 수 있어요.';
  return '저장하면 원본 공고 페이지 캡처가 자동 예약돼요.';
}

function getSourceLabel(job) {
  const sourceKey = String(job.source || '').replace(/^naver_/, '');
  return job.sourceName || SOURCE_NAMES[sourceKey] || sourceKey || '기타';
}

function getPrimaryJobUrl(job, duplicateLinks = getDuplicateLinks(job)) {
  return duplicateLinks[0]?.url || job.url || '';
}

function getDuplicateLinks(job) {
  const links = [];
  if (job.url) links.push({ url: job.url, source: job.source, label: getSourceLabel(job) });
  for (const item of Array.isArray(job.alternateUrls) ? job.alternateUrls : []) {
    const url = typeof item === 'string' ? item : item?.url;
    const source = typeof item === 'string' ? '' : item?.source;
    if (!url || links.some(link => link.url === url)) continue;
    const sourceKey = String(source || '').replace(/^naver_/, '');
    links.push({
      url,
      source,
      label: SOURCE_NAMES[sourceKey] || sourceKey || '원본',
    });
  }
  return links.sort((a, b) => getJobLinkScore(b) - getJobLinkScore(a));
}

function getGroupedPositions(job) {
  if (!Array.isArray(job.groupChildren)) return [];
  return job.groupChildren
    .filter(item => item && item.title)
    .filter(item => normalizeCompact(item.title) !== normalizeCompact(job.title));
}

function compactGroupedPositionTitle(title) {
  return String(title || '')
    .replace(/^\s*\[[^\]]+\]\s*/, '')
    .replace(/^20\d{2}\s*(?:NAVER\s*)?하계\s*인턴십\s*[:：]\s*/i, '')
    .replace(/^비즈니스\s*트랙\s*\(체험형\)\s*-\s*/i, '')
    .replace(/^프로덕트\s*트랙\s*\(체험형\)\s*-\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 42);
}

function normalizeCompact(value) {
  return String(value || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
}

function getJobLinkScore(link) {
  const source = String(link?.source || '').replace(/^naver_/, '');
  const url = String(link?.url || '').toLowerCase();
  const sourceScore = {
    samsung: 100,
    lgcareers: 100,
    lotte: 100,
    navercareers: 100,
    kakaocareers: 100,
    toss: 100,
    cj: 100,
    skcareers: 100,
    wanted: 70,
    jobkorea: 66,
    saramin: 66,
    incruit: 64,
    catch: 62,
    linkareer: 60,
    remember: 58,
    superookie: 55,
    indieswork: 55,
    jasoseol: 50,
    naver: 20,
  }[source] || 30;

  const urlBonus = /careers?|recruit|apply|join|jobs?/.test(url) ? 8 : 0;
  return sourceScore + urlBonus;
}

function getCompanyResearchLinks(company, job) {
  const cleanCompany = company && company !== '회사명 확인 필요' ? company : String(job.company || '').trim();
  const query = encodeURIComponent(cleanCompany || '회사');
  const officialUrl = getOfficialCareerResearchUrl(cleanCompany, job);

  return [
    { label: '잡플래닛', url: `https://www.jobplanet.co.kr/search?query=${query}`, primary: true },
    { label: '블라인드', url: `https://www.teamblind.com/kr/search/${query}`, primary: true },
    { label: '캐치', url: `https://www.google.com/search?q=${encodeURIComponent(`${cleanCompany} site:catch.co.kr 기업리뷰`)}`, primary: true },
    { label: '네이버 뉴스', url: `https://search.naver.com/search.naver?where=news&query=${query}` },
    { label: '공식 채용', url: officialUrl },
    { label: 'DART', url: `https://dart.fss.or.kr/dsab007/main.do?option=corp&textCrpNm=${query}` },
    { label: '원티드 인사이트', url: `https://www.google.com/search?q=${encodeURIComponent(`${cleanCompany} site:wanted.co.kr/company`)}` },
  ];
}

function getOfficialCareerResearchUrl(company, job) {
  const officialLink = getDuplicateLinks(job).find(link => isOfficialSource(link.source) || isLikelyOfficialCareerUrl(link.url));
  if (officialLink?.url) return officialLink.url;
  return `https://www.google.com/search?q=${encodeURIComponent(`${company || ''} 채용 공식`)}`;
}

function isOfficialSource(source) {
  return ['samsung', 'lgcareers', 'lotte', 'navercareers', 'kakaocareers', 'toss', 'cj', 'skcareers']
    .includes(String(source || '').replace(/^naver_/, ''));
}

function isLikelyOfficialCareerUrl(url) {
  return /careers?|recruit|apply|join|jobs?/.test(String(url || '').toLowerCase());
}
