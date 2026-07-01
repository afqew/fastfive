import { Suspense, lazy } from 'react';
import { SOURCE_LABELS as SOURCE_NAMES } from '../jobOptions';
import { getCompanyBadges, getDisplayCompanyName } from '../companyClassifier';
import { getInternPeriodBadges } from '../internshipPeriod';
import { classifyWorkSetting } from '../locationFilters';

const ApplicationTracker = lazy(() => import('./ApplicationTracker'));

export default function JobCard({
  job,
  isFavorite = false,
  onToggleFavorite,
  showApplicationTracker = false,
  applicationStatuses = [],
  onUpdateFavorite,
  onHide,
  onUploadAttachment,
  uploadState,
  onOpenAttachment,
  onRequestSnapshot,
  onOpenSnapshot,
  analysis,
  analysisRequest,
  onRequestAnalysis,
}) {
  const sourceLabel = getSourceLabel(job);
  const deadline = formatDeadline(job.deadline);
  const isExpiringSoon = isExpiring(job.deadline);
  const companyBadges = getCompanyBadges(job);
  const internPeriodBadges = getInternPeriodBadges(job);
  const workSetting = classifyWorkSetting(job);
  const experienceLabel = formatExperienceLabel(job);
  const displayCompany = getDisplayCompanyName(job);
  const duplicateLinks = getDuplicateLinks(job);
  const primaryUrl = getPrimaryJobUrl(job, duplicateLinks);
  const hasPrimaryUrl = Boolean(primaryUrl);
  const CardBody = hasPrimaryUrl ? 'a' : 'div';
  const groupedPositions = getGroupedPositions(job);

  return (
    <article className="relative bg-white rounded-xl border border-gray-200 hover:shadow-md hover:border-blue-300 transition-all duration-150">
      {onHide && (
        <button
          type="button"
          onClick={() => onHide(job)}
          aria-label="이 공고 숨기기"
          title="이 공고 숨기기"
          className="absolute left-3 top-3 z-[1] rounded-full border border-gray-200 bg-white px-2.5 py-1 text-xs text-gray-400 transition-colors hover:border-gray-300 hover:bg-gray-50 hover:text-gray-700"
        >
          숨김
        </button>
      )}
      <button
        type="button"
        onClick={() => onToggleFavorite?.(job)}
        aria-label={isFavorite ? '저장 해제' : '공고 저장'}
        title={isFavorite ? '저장 해제' : '공고 저장'}
        className={`absolute right-3 top-3 z-[1] flex h-8 w-8 items-center justify-center rounded-full border text-lg leading-none transition-colors ${
          isFavorite
            ? 'border-amber-200 bg-amber-50 text-amber-500 hover:bg-amber-100'
            : 'border-gray-200 bg-white text-gray-300 hover:border-amber-200 hover:text-amber-500'
        }`}
      >
        {isFavorite ? '★' : '☆'}
      </button>

      <CardBody
        {...(hasPrimaryUrl ? {
          href: primaryUrl,
          target: '_blank',
          rel: 'noopener noreferrer',
        } : {})}
        className={`block p-5 pr-12 ${onHide ? 'pt-12' : ''}`}
      >
        {/* 상단: 근무방식 + 마감 */}
        <div className="flex items-center justify-end gap-2 mb-2 min-h-5">
          {workSetting.ids.includes('remote') && (
            <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-medium">원격</span>
          )}
          {workSetting.ids.includes('hybrid') && (
            <span className="text-xs bg-sky-100 text-sky-700 px-2 py-0.5 rounded-full font-medium">하이브리드</span>
          )}
          {deadline && (
            <span className={`text-xs ${isExpiringSoon ? 'text-red-500 font-semibold' : 'text-gray-400'}`}>
              {deadline}
            </span>
          )}
        </div>

        {/* 회사명 */}
        <div className="flex flex-wrap items-center gap-1.5 mb-1">
          <p className="text-sm text-gray-500 min-w-0 truncate">{displayCompany}</p>
          {companyBadges.map(badge => (
            <span
              key={badge.id}
              className={`text-[11px] font-medium px-1.5 py-0.5 rounded-md border ${badge.color}`}
            >
              {badge.label}
            </span>
          ))}
          {internPeriodBadges.map(badge => (
            <span
              key={badge.id}
              className={`text-[11px] font-medium px-1.5 py-0.5 rounded-md border ${badge.color}`}
            >
              {badge.label}
            </span>
          ))}
        </div>

        {/* 직무명 */}
        <h3 className="text-base font-semibold text-gray-900 mb-2 line-clamp-2 leading-snug">
          {job.title}
        </h3>

        {/* 조건: 경력 | 지역 */}
        <div className="flex items-center gap-2 text-sm text-gray-500 mb-3">
          <span>{experienceLabel}</span>
          <span className="text-gray-300">|</span>
          <span>{job.location || '위치 미정'}</span>
          {job.employmentType && job.employmentType !== '정규직' && (
            <>
              <span className="text-gray-300">|</span>
              <span>{job.employmentType}</span>
            </>
          )}
        </div>

        {/* 태그 */}
        <div className="flex flex-wrap gap-1">
          <span className="text-xs bg-gray-100 text-gray-500 px-2 py-0.5 rounded-md">
            {sourceLabel}
          </span>
          {job.duplicateGroupType === 'campaign' && groupedPositions.length > 0 && (
            <span className="text-xs bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-md">
              하위 포지션 {groupedPositions.length}개
            </span>
          )}
          {job.skills?.slice(0, 4).map(skill => (
            <span key={skill} className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-md">
              {skill}
            </span>
          ))}
          {job.skills?.length > 4 && (
            <span className="text-xs text-gray-400 px-1 py-0.5">+{job.skills.length - 4}</span>
          )}
        </div>

        {groupedPositions.length > 0 && (
          <div className="mt-3 border-t border-gray-100 pt-2">
            <p className="mb-1 text-[11px] font-medium text-gray-400">
              {job.duplicateGroupType === 'campaign' ? '하위 포지션' : '묶인 공고'} {groupedPositions.length}개
            </p>
            <div className="flex flex-wrap gap-1">
              {groupedPositions.slice(0, 8).map(position => (
                <button
                  type="button"
                  key={`${position.source}-${position.url || position.id}-${position.title}`}
                  onClick={event => {
                    event.preventDefault();
                    event.stopPropagation();
                    if (position.url) window.open(position.url, '_blank', 'noopener,noreferrer');
                  }}
                  className="max-w-full truncate rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] text-indigo-700 hover:bg-indigo-100"
                  title={position.title}
                >
                  {compactGroupedPositionTitle(position.title)}
                </button>
              ))}
              {groupedPositions.length > 8 && (
                <span className="rounded-md bg-gray-100 px-2 py-0.5 text-[11px] text-gray-400">
                  +{groupedPositions.length - 8}
                </span>
              )}
            </div>
          </div>
        )}

        {duplicateLinks.length > 1 && (
          <div className="mt-3 border-t border-gray-100 pt-2">
            <p className="mb-1 text-[11px] font-medium text-gray-400">같은 공고 {duplicateLinks.length}곳</p>
            <div className="flex flex-wrap gap-1">
              {duplicateLinks.map(link => (
                <button
                  type="button"
                  key={`${link.source}-${link.url}`}
                  onClick={event => {
                    event.preventDefault();
                    event.stopPropagation();
                    window.open(link.url, '_blank', 'noopener,noreferrer');
                  }}
                  className="rounded-md bg-gray-100 px-2 py-0.5 text-[11px] text-gray-500 hover:bg-gray-200 hover:text-gray-700"
                >
                  {link.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </CardBody>

      {showApplicationTracker && (
        <Suspense fallback={<div className="border-t border-gray-100 p-4 text-xs text-gray-400">지원 관리 불러오는 중</div>}>
          <ApplicationTracker
            job={job}
            statuses={applicationStatuses}
            onChange={patch => onUpdateFavorite?.(job, patch)}
            onUploadAttachment={file => onUploadAttachment?.(job, file)}
            uploadState={uploadState}
            onOpenAttachment={onOpenAttachment}
            onRequestSnapshot={onRequestSnapshot}
            onOpenSnapshot={onOpenSnapshot}
            analysis={analysis}
            analysisRequest={analysisRequest}
            onRequestAnalysis={onRequestAnalysis}
          />
        </Suspense>
      )}
    </article>
  );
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

function formatExperienceLabel(job) {
  const raw = String(job.experience || '').replace(/\s+/g, ' ').trim();
  if (!raw || isRepeatedTitleText(raw, job.title)) {
    return inferExperienceLabel(`${job.title || ''} ${job.description || ''}`) || '경력 정보 없음';
  }

  return raw;
}

function isRepeatedTitleText(value, title) {
  const left = compactText(value);
  const right = compactText(title);
  if (!left || !right) return false;
  if (left === right) return true;
  return left.length >= 10 && right.length >= 10 && (left.includes(right) || right.includes(left));
}

function inferExperienceLabel(text) {
  const value = String(text || '');
  const hasNewcomerAndExperienced = /신입\s*[\/·,+&및-]\s*경력|경력\s*[\/·,+&및-]\s*신입|신입\s*및\s*경력|신입경력/i.test(value);
  if (/경력\s*무관|경력무관|무관/i.test(value)) return '경력무관';
  const range = value.match(/(\d+)\s*[~-]\s*(\d+)\s*년/);
  if (range) return hasNewcomerAndExperienced ? `신입/경력 ${range[1]}~${range[2]}년` : `${range[1]}~${range[2]}년`;
  const min = value.match(/(\d+)\s*년\s*(이상|차 이상|이상자|부터|\+|↑)/);
  if (min) return hasNewcomerAndExperienced ? `신입/경력 ${min[1]}년 이상` : `${min[1]}년 이상`;
  const max = value.match(/(\d+)\s*년\s*(이하|↓)/);
  if (max) return hasNewcomerAndExperienced ? `신입/경력 ${max[1]}년 이하` : `${max[1]}년 이하`;
  if (hasNewcomerAndExperienced) return '신입/경력';
  const year = value.match(/(\d+)\s*년/);
  if (year) return `${year[1]}년`;
  if (/신입|인턴|intern/i.test(value)) return '신입';
  if (/경력/i.test(value)) return '경력';
  return '';
}

function compactText(value) {
  return String(value || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
}

function formatDeadline(deadline) {
  if (!deadline) return null;
  const d = parseDeadlineDate(deadline);
  if (isNaN(d)) return null;
  return `마감 ${d.getMonth() + 1}/${d.getDate()}`;
}

function isExpiring(deadline) {
  if (!deadline) return false;
  const d = parseDeadlineDate(deadline);
  const diff = d - new Date();
  return diff > 0 && diff < 3 * 24 * 60 * 60 * 1000; // 3일 이내
}

function parseDeadlineDate(value) {
  const raw = String(value || '').trim();
  const match = raw.match(/(20\d{2})\D{0,4}(\d{1,2})\D{0,4}(\d{1,2})/);
  if (match) {
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 23, 59, 59, 999);
  }
  return new Date(raw);
}
