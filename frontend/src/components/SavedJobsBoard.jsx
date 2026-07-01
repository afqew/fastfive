import { useState } from 'react';
import JobCard from './JobCard';
import { getDisplayCompanyName } from '../companyClassifier';

export default function SavedJobsBoardView({
  groups,
  selectedJob,
  isFavoriteJob,
  onToggleFavorite,
  onSelectJob,
  onBackToList,
  onUpdateFavorite,
  onAddManualJob,
  onUploadAttachment,
  uploadProgressMap,
  onOpenAttachment,
  onRequestSnapshot,
  onOpenSnapshot,
  analyses = {},
  analysisRequests = {},
  onRequestAnalysis,
  applicationStatuses = [],
  getFavoriteKey,
  getFavoriteDocId,
}) {
  if (selectedJob) {
    const favoriteKey = getFavoriteKey(selectedJob);
    const favoriteDocId = getFavoriteDocId(favoriteKey);
    return (
      <SavedJobDetailPage
        job={selectedJob}
        isFavorite={isFavoriteJob(selectedJob)}
        onToggleFavorite={onToggleFavorite}
        onBack={onBackToList}
        onUpdateFavorite={onUpdateFavorite}
        onUploadAttachment={onUploadAttachment}
        uploadState={uploadProgressMap?.[favoriteKey]}
        onOpenAttachment={onOpenAttachment}
        onRequestSnapshot={onRequestSnapshot}
        onOpenSnapshot={onOpenSnapshot}
        analysis={analyses[favoriteDocId]}
        analysisRequest={analysisRequests[favoriteDocId]}
        onRequestAnalysis={onRequestAnalysis}
        applicationStatuses={applicationStatuses}
      />
    );
  }

  const visibleGroups = groups.filter(group => group.jobs.length > 0);

  return (
    <div className="space-y-6">
      <ManualFavoriteJobPanel onAdd={onAddManualJob} applicationStatuses={applicationStatuses} />
      <SavedStatusSummary groups={groups} />
      {visibleGroups.length === 0 ? (
        <FavoriteEmptyState />
      ) : visibleGroups.map(group => (
        <section key={group.value} className="space-y-3">
          <div className="flex items-center justify-between border-b border-gray-200 pb-2">
            <h2 className="text-sm font-semibold text-gray-900">{group.label}</h2>
            <span className="text-xs text-gray-400">{group.jobs.length}개</span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {group.jobs.map(job => {
              const favoriteKey = getFavoriteKey(job);
              const favoriteDocId = getFavoriteDocId(favoriteKey);
              return (
                <SavedJobSummaryCard
                  key={favoriteKey || job._docId || job.id}
                  job={job}
                  groupLabel={group.label}
                  onSelect={onSelectJob}
                  onToggleFavorite={onToggleFavorite}
                  analysis={analyses[favoriteDocId]}
                  analysisRequest={analysisRequests[favoriteDocId]}
                  applicationStatuses={applicationStatuses}
                />
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

function ManualFavoriteJobPanel({ onAdd, applicationStatuses }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    title: '',
    company: '',
    location: '',
    employmentType: '',
    experience: '',
    deadline: '',
    applicationStatus: 'planned',
  });

  function updateField(field, value) {
    setForm(prev => ({ ...prev, [field]: value }));
  }

  function resetForm() {
    setForm({
      title: '',
      company: '',
      location: '',
      employmentType: '',
      experience: '',
      deadline: '',
      applicationStatus: 'planned',
    });
  }

  function submitManualJob(event) {
    event.preventDefault();
    const title = form.title.trim();
    if (!title) return;
    onAdd?.({ ...form, title });
    resetForm();
    setOpen(false);
  }

  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-gray-900">수기 공고 추가</h2>
          <p className="mt-1 text-xs text-gray-500">공고 링크가 없어도 컨설팅 RA처럼 직접 지원할 곳을 관리할 수 있어요.</p>
        </div>
        <button
          type="button"
          onClick={() => setOpen(prev => !prev)}
          className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800"
        >
          {open ? '닫기' : '직접 추가'}
        </button>
      </div>

      {open && (
        <form onSubmit={submitManualJob} className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          <FormInput
            label="공고 이름"
            value={form.title}
            onChange={value => updateField('title', value)}
            placeholder="예: 컨설팅 RA 인턴"
            className="md:col-span-2"
            autoFocus
          />
          <FormInput
            label="회사명"
            value={form.company}
            onChange={value => updateField('company', value)}
            placeholder="선택"
          />
          <label className="space-y-1">
            <span className="text-xs font-medium text-gray-600">상태</span>
            <select
              value={form.applicationStatus}
              onChange={event => updateField('applicationStatus', event.target.value)}
              className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-blue-300 focus:outline-none"
            >
              {applicationStatuses.map(option => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>
          <FormInput label="지역" value={form.location} onChange={value => updateField('location', value)} placeholder="선택" />
          <FormInput label="고용형태" value={form.employmentType} onChange={value => updateField('employmentType', value)} placeholder="예: 인턴" />
          <FormInput label="경력" value={form.experience} onChange={value => updateField('experience', value)} placeholder="예: 신입" />
          <label className="space-y-1">
            <span className="text-xs font-medium text-gray-600">마감일</span>
            <input
              type="date"
              value={form.deadline}
              onChange={event => updateField('deadline', event.target.value)}
              className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-blue-300 focus:outline-none"
            />
          </label>
          <div className="flex items-end md:col-span-2 xl:col-span-4">
            <button
              type="submit"
              disabled={!form.title.trim()}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-200"
            >
              저장한 공고에 추가
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

function FormInput({ label, value, onChange, placeholder, className = '', autoFocus = false }) {
  return (
    <label className={`space-y-1 ${className}`}>
      <span className="text-xs font-medium text-gray-600">{label}</span>
      <input
        value={value}
        onChange={event => onChange(event.target.value)}
        placeholder={placeholder}
        className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-blue-300 focus:outline-none"
        autoFocus={autoFocus}
      />
    </label>
  );
}

function SavedJobDetailPage({
  job,
  isFavorite,
  onToggleFavorite,
  onBack,
  onUpdateFavorite,
  onUploadAttachment,
  uploadState,
  onOpenAttachment,
  onRequestSnapshot,
  onOpenSnapshot,
  analysis,
  analysisRequest,
  onRequestAnalysis,
  applicationStatuses,
}) {
  const primaryUrl = getSavedJobPrimaryUrl(job);
  const company = getDisplayCompanyName(job);

  return (
    <section className="space-y-4">
      <div className="rounded-xl border border-gray-200 bg-white p-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="mb-3 rounded-lg border border-gray-200 px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-50"
            >
              저장 공고 목록
            </button>
            <p className="text-sm text-gray-500">{company}</p>
            <h2 className="mt-1 text-xl font-semibold leading-snug text-gray-950">{job.title || '제목 미정'}</h2>
            <div className="mt-3 flex flex-wrap gap-2 text-xs text-gray-500">
              {getSavedJobDetailMeta(job, applicationStatuses).map(item => (
                <span key={item} className="rounded-md bg-gray-100 px-2 py-1">{item}</span>
              ))}
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onToggleFavorite?.(job)}
              className={`rounded-lg border px-3 py-2 text-sm font-medium ${
                isFavorite
                  ? 'border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100'
                  : 'border-gray-200 text-gray-600 hover:bg-gray-50'
              }`}
            >
              {isFavorite ? '저장됨' : '다시 저장'}
            </button>
            {primaryUrl && (
              <a
                href={primaryUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800"
              >
                공고 바로가기
              </a>
            )}
          </div>
        </div>
      </div>

      <JobCard
        job={job}
        isFavorite={isFavorite}
        onToggleFavorite={onToggleFavorite}
        showApplicationTracker
        applicationStatuses={applicationStatuses}
        onUpdateFavorite={onUpdateFavorite}
        onUploadAttachment={onUploadAttachment}
        uploadState={uploadState}
        onOpenAttachment={onOpenAttachment}
        onRequestSnapshot={onRequestSnapshot}
        onOpenSnapshot={onOpenSnapshot}
        analysis={analysis}
        analysisRequest={analysisRequest}
        onRequestAnalysis={onRequestAnalysis}
      />
    </section>
  );
}

function SavedJobSummaryCard({ job, groupLabel, onSelect, onToggleFavorite, analysis, analysisRequest, applicationStatuses }) {
  const statusLabel = getApplicationStatusLabel(job.applicationStatus, applicationStatuses);
  const analysisLabel = getSavedJobAnalysisLabel(analysis, analysisRequest);
  const meta = getSavedJobSummaryMeta(job);
  const memoPreview = getSavedJobMemoPreview(job);

  return (
    <article className="relative rounded-xl border border-gray-200 bg-white transition-colors hover:border-blue-300 hover:bg-blue-50/30">
      <button
        type="button"
        onClick={() => onSelect?.(job)}
        className="block w-full p-4 pr-12 text-left"
      >
        <div className="mb-2 flex flex-wrap items-center gap-1.5">
          <span className="rounded-md bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-600">{statusLabel}</span>
          {groupLabel !== statusLabel && (
            <span className="rounded-md bg-gray-100 px-2 py-0.5 text-[11px] text-gray-500">{groupLabel}</span>
          )}
          {job.isManual && (
            <span className="rounded-md bg-violet-50 px-2 py-0.5 text-[11px] text-violet-700">수기</span>
          )}
          {analysisLabel && (
            <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[11px] text-blue-700">{analysisLabel}</span>
          )}
        </div>
        <p className="truncate text-sm text-gray-500">{getDisplayCompanyName(job)}</p>
        <h3 className="mt-1 line-clamp-2 min-h-11 text-base font-semibold leading-snug text-gray-950">
          {job.title || '제목 미정'}
        </h3>
        <div className="mt-3 flex flex-wrap gap-x-2 gap-y-1 text-xs text-gray-500">
          {meta.map(item => (
            <span key={item}>{item}</span>
          ))}
        </div>
        {memoPreview && (
          <p className="mt-3 line-clamp-3 rounded-lg bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-900">
            {memoPreview}
          </p>
        )}
        {Array.isArray(job.attachments) && job.attachments.length > 0 && (
          <p className="mt-2 text-xs text-gray-400">첨부 {job.attachments.length}개</p>
        )}
      </button>
      <button
        type="button"
        onClick={() => onToggleFavorite?.(job)}
        aria-label="저장 해제"
        title="저장 해제"
        className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full border border-amber-200 bg-amber-50 text-lg leading-none text-amber-500 hover:bg-amber-100"
      >
        ★
      </button>
    </article>
  );
}

function SavedStatusSummary({ groups }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
      {groups.map(group => (
        <div key={group.value} className="rounded-lg border border-gray-200 bg-white px-3 py-2">
          <p className="text-xs text-gray-400">{group.label}</p>
          <p className="mt-1 text-lg font-semibold text-gray-900">{group.jobs.length}</p>
        </div>
      ))}
    </div>
  );
}

function FavoriteEmptyState() {
  return (
    <div className="py-16 text-center text-gray-400">
      <p className="text-2xl mb-2">☆</p>
      <p className="font-medium">아직 저장한 공고가 없어요</p>
      <p className="text-sm mt-1">관심 있는 공고의 별표를 누르거나 직접 추가하면 여기에 모여요</p>
    </div>
  );
}

function getSavedJobMemoPreview(job) {
  const memo = String(job?.applicationMemo || '').replace(/\s+/g, ' ').trim();
  if (!memo) return '';
  return memo.length > 180 ? `${memo.slice(0, 180)}...` : memo;
}

function getSavedJobSummaryMeta(job) {
  return [
    formatDeadlineDate(job.deadline),
    job.location || '위치 미정',
    formatSavedExperience(job),
  ].filter(Boolean);
}

function getSavedJobDetailMeta(job, applicationStatuses) {
  return [
    getApplicationStatusLabel(job.applicationStatus, applicationStatuses),
    formatDeadlineDate(job.deadline),
    job.location || '위치 미정',
    formatSavedExperience(job),
    job.employmentType || '',
    job.salary || '',
  ].filter(Boolean);
}

function getApplicationStatusLabel(status, applicationStatuses) {
  return applicationStatuses.find(option => option.value === (status || 'watching'))?.label || '관심';
}

function getSavedJobAnalysisLabel(analysis, request) {
  const status = analysis?.status || request?.status || '';
  if (status === 'ready') return '분석 완료';
  if (status === 'queued') return '분석 대기';
  if (status === 'processing') return '분석 중';
  if (status === 'failed') return '분석 실패';
  return '';
}

function getSavedJobPrimaryUrl(job) {
  if (job?.url) return job.url;
  const firstAlternate = Array.isArray(job?.alternateUrls) ? job.alternateUrls[0] : null;
  if (!firstAlternate) return '';
  return typeof firstAlternate === 'string' ? firstAlternate : firstAlternate?.url || '';
}

function formatSavedExperience(job) {
  const raw = String(job?.experience || '').replace(/\s+/g, ' ').trim();
  if (!raw || isRepeatedTitleText(raw, job?.title)) {
    return inferExperience(`${job?.title || ''} ${job?.description || ''}`) || '경력 정보 없음';
  }
  return raw.length > 42 ? `${raw.slice(0, 42)}...` : raw;
}

function isRepeatedTitleText(value, title) {
  const left = compactText(value);
  const right = compactText(title);
  return Boolean(left && right && (left === right || right.includes(left) || left.includes(right)));
}

function compactText(value) {
  return String(value || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
}

function inferExperience(text) {
  const value = String(text || '');
  if (/경력\s*무관|신입\s*\/\s*경력|신입\s*및\s*경력|신입\s*경력/.test(value)) return '경력무관';
  if (/신입/.test(value)) return '신입';
  const years = value.match(/(\d+)\s*년\s*(?:이상|차|~|-)/);
  if (years) return `경력 ${years[1]}년 이상`;
  if (/인턴/.test(value)) return '인턴';
  return '';
}

function formatDeadlineDate(value) {
  const date = parseDeadlineDate(value);
  if (!date) return '마감일 미정';
  return `${date.getMonth() + 1}/${date.getDate()} 마감`;
}

function parseDeadlineDate(value) {
  const raw = String(value || '').trim();
  if (!raw) return null;
  const iso = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
  const md = raw.match(/(\d{1,2})[./월]\s*(\d{1,2})/);
  if (md) return new Date(new Date().getFullYear(), Number(md[1]) - 1, Number(md[2]));
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? new Date(parsed) : null;
}
