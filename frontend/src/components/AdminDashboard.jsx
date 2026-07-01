import { useEffect, useMemo, useState } from 'react';

const COMPANY_CATEGORY_EDIT_OPTIONS = [
  { value: 'large', label: '대기업' },
  { value: 'startup', label: '스타트업' },
  { value: 'foreign', label: '외국계' },
  { value: 'finance', label: '금융권' },
  { value: 'public', label: '공공기관' },
  { value: 'mid', label: '중견/브랜드' },
  { value: 'small', label: '중소기업' },
  { value: 'nonprofit', label: '비영리/협회' },
  { value: 'unknown', label: '검토필요' },
];

const COMPANY_CATEGORY_LABELS = {
  large: '대기업',
  startup: '스타트업',
  foreign: '외국계',
  mid: '중견/브랜드',
  small: '중소기업',
  finance: '금융권',
  public: '공공기관',
  nonprofit: '비영리/협회',
  unknown: '검토필요',
  other: '검토필요',
};

function normalizeCompanyCategoryId(id) {
  if (!id || id === 'other') return 'unknown';
  return COMPANY_CATEGORY_LABELS[id] ? id : 'unknown';
}

function normalizeCompanyCategories(categories = [], primary = 'unknown') {
  const ids = [
    primary,
    ...(Array.isArray(categories) ? categories : []),
  ]
    .map(normalizeCompanyCategoryId)
    .filter(id => COMPANY_CATEGORY_LABELS[id]);
  return Array.from(new Set(ids.length ? ids : ['unknown'])).slice(0, 6);
}

export default function AdminRoutePage({
  authUser,
  authStatus,
  stats,
  loading,
  error,
  companyClassification,
  companyClassificationStatus,
  companyClassificationSavingKey,
  applicationStatuses = [],
  embedded = false,
  onSubmit,
  onRefresh,
  onSaveCompanyClassification,
  onBackfillCompanyClassifications,
  onSignOut,
}) {
  const dashboard = (
    <AdminDashboard
      data={stats}
      loading={loading}
      error={error}
      companyClassification={companyClassification}
      companyClassificationStatus={companyClassificationStatus}
      companyClassificationSavingKey={companyClassificationSavingKey}
      applicationStatuses={applicationStatuses}
      onRefresh={onRefresh}
      onSaveCompanyClassification={onSaveCompanyClassification}
      onBackfillCompanyClassifications={onBackfillCompanyClassifications}
    />
  );

  if (embedded) return dashboard;

  if (!authUser) {
    return (
      <div className="min-h-screen bg-gray-50 px-4 py-10">
        <AdminLoginScreen status={authStatus} onSubmit={onSubmit} />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="border-b border-gray-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-lg font-bold text-gray-900">Gugujik Admin</h1>
            <p className="mt-1 text-xs text-gray-500">Operations dashboard for usage, crawl status, and company classification.</p>
          </div>
          <div className="flex items-center gap-2">
            <a
              href="/"
              className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs text-gray-500 hover:bg-gray-50"
            >
              Jobs
            </a>
            <button
              type="button"
              onClick={onSignOut}
              className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs text-gray-500 hover:bg-gray-50"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">
        {dashboard}
      </main>
    </div>
  );
}

function AdminLoginScreen({ status, onSubmit }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  return (
    <div className="mx-auto flex min-h-[calc(100vh-5rem)] max-w-sm items-center">
      <form
        onSubmit={event => {
          event.preventDefault();
          onSubmit?.({ username, password });
        }}
        className="w-full rounded-xl border border-gray-200 bg-white p-5 shadow-sm"
      >
        <h1 className="text-lg font-bold text-gray-900">관리자 로그인</h1>
        <p className="mt-1 text-sm text-gray-500">운영 대시보드는 지정된 관리자 계정만 접근할 수 있어요.</p>

        <label className="mt-5 block text-xs font-medium text-gray-500">
          아이디
          <input
            type="text"
            value={username}
            onChange={event => setUsername(event.target.value)}
            required
            autoComplete="username"
            className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-300"
          />
        </label>

        <label className="mt-3 block text-xs font-medium text-gray-500">
          비밀번호
          <input
            type="password"
            value={password}
            onChange={event => setPassword(event.target.value)}
            required
            minLength={6}
            autoComplete="current-password"
            className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-300"
          />
        </label>

        {status && (
          <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{status}</p>
        )}

        <button
          type="submit"
          className="mt-4 w-full rounded-lg bg-gray-900 px-3 py-2 text-sm font-medium text-white hover:bg-gray-800"
        >
          로그인
        </button>
      </form>
    </div>
  );
}

export function AdminDashboard({
  data,
  loading,
  error,
  companyClassification,
  companyClassificationStatus,
  companyClassificationSavingKey,
  applicationStatuses = [],
  onRefresh,
  onSaveCompanyClassification,
  onBackfillCompanyClassifications,
}) {
  const applicationStatusLabels = useMemo(
    () => Object.fromEntries((applicationStatuses || []).map(option => [option.value, option.label])),
    [applicationStatuses]
  );
  const stats = data?.stats || {};
  const cards = [
    { label: '가입 사용자', value: stats.authUserCount },
    { label: '오늘 신규 가입', value: stats.newUsersToday },
    { label: '7일 신규 가입', value: stats.newUsersLast7Days },
    { label: '오늘 활성 사용자', value: stats.activeToday },
    { label: '7일 활성 사용자', value: stats.activeLast7Days },
    { label: '방문 기록 사용자', value: stats.usersWithActivity },
    { label: '누적 방문 기록', value: stats.totalVisits },
    { label: '전체 공고', value: stats.totalJobs },
    { label: '화면 노출 공고', value: stats.visibleJobs },
    { label: '숨김 중복 공고', value: stats.hiddenDuplicateJobs },
    { label: '저장한 공고', value: stats.savedJobs },
    { label: '메모 있는 저장공고', value: stats.savedJobsWithMemo },
    { label: '첨부 있는 저장공고', value: stats.savedJobsWithAttachment },
    { label: '숨긴 공고', value: stats.hiddenJobs },
    { label: '분석 요청', value: stats.analysisRequests },
    { label: '공고 스냅샷 요청', value: stats.snapshotRequests },
  ];

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gray-200 bg-white p-4">
        <div>
          <h2 className="text-base font-semibold text-gray-900">어드민 대시보드</h2>
          <p className="mt-1 text-xs text-gray-500">
            사용자 수, 공고 수집 상태, 개인 기능 사용량을 빠르게 확인해.
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="rounded-lg border border-gray-200 px-3 py-2 text-xs text-gray-600 hover:bg-gray-50 disabled:opacity-50"
        >
          {loading ? '불러오는 중' : '새로고침'}
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map(card => (
          <div key={card.label} className="rounded-lg border border-gray-200 bg-white p-4">
            <p className="text-xs text-gray-500">{card.label}</p>
            <p className="mt-2 text-2xl font-semibold text-gray-900">
              {formatNumber(card.value)}
            </p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <AdminCountPanel
          title="지원 상태 분포"
          emptyLabel="저장한 공고 상태가 아직 없어."
          counts={data?.applicationStatusCounts}
          labelMap={applicationStatusLabels}
        />
        <AdminCountPanel
          title="소스별 전체 공고"
          emptyLabel="소스별 공고 수가 없어."
          counts={data?.jobSourceStats?.sourceCounts}
        />
        <AdminCountPanel
          title="소스별 노출 공고"
          emptyLabel="노출 공고 수가 없어."
          counts={data?.jobSourceStats?.visibleSourceCounts}
        />
      </div>

      <AdminCompanyClassificationPanel
        inventory={companyClassification}
        status={companyClassificationStatus}
        savingKey={companyClassificationSavingKey}
        onSaveCompany={onSaveCompanyClassification}
        onBackfill={onBackfillCompanyClassifications}
      />

      <div className="rounded-lg border border-gray-200 bg-white p-4">
        <h3 className="text-sm font-semibold text-gray-900">최근 수집 로그</h3>
        <div className="mt-3 divide-y divide-gray-100">
          {(data?.recentCrawlLogs || []).length === 0 ? (
            <p className="py-4 text-sm text-gray-500">아직 표시할 수집 로그가 없어.</p>
          ) : (
            data.recentCrawlLogs.map(log => (
              <div key={log.id} className="py-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-gray-800">{formatAdminDateTime(log.timestamp)}</span>
                  <span className="text-xs text-gray-500">
                    수집 {formatNumber(log.total)} / 필터 후 {formatNumber(log.filtered)} / 신규 {formatNumber(log.newJobs)}
                  </span>
                </div>
                <p className="mt-1 text-xs text-gray-400">
                  {formatSourceCounts(log.sources)}
                </p>
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  );
}


function AdminCountPanel({ title, counts = {}, labelMap = {}, emptyLabel }) {
  const entries = Object.entries(counts || {})
    .sort((a, b) => Number(b[1] || 0) - Number(a[1] || 0))
    .slice(0, 12);

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4">
      <h3 className="text-sm font-semibold text-gray-900">{title}</h3>
      <div className="mt-3 space-y-2">
        {entries.length === 0 ? (
          <p className="py-4 text-sm text-gray-500">{emptyLabel}</p>
        ) : (
          entries.map(([key, count]) => (
            <div key={key} className="flex items-center justify-between gap-3 text-sm">
              <span className="min-w-0 truncate text-gray-600">{labelMap[key] || key}</span>
              <span className="shrink-0 font-semibold text-gray-900">{formatNumber(count)}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function AdminCompanyClassificationPanel({ inventory, status, savingKey, onSaveCompany, onBackfill }) {
  const groups = inventory?.groups || [];
  const summary = inventory?.summary || {};

  return (
    <section className="rounded-lg border border-gray-200 bg-white p-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 className="text-sm font-semibold text-gray-900">기업유형 분류 현황</h3>
          <p className="mt-1 text-xs leading-relaxed text-gray-500">
            기준: 공식 대기업 소스와 대기업 사전 매칭을 먼저 보고, 그다음 스타트업/외국계/금융권/공공기관/중견 키워드를 붙여요.
            그래도 못 잡으면 원티드·슈퍼루키·리멤버는 스타트업, 잡코리아·사람인·인크루트·링커리어·자소설·인디스워크·캐치는 중견/브랜드 쪽으로 임시 분류돼요.
          </p>
        </div>
        <span className="shrink-0 rounded-lg bg-gray-50 px-3 py-1.5 text-xs font-medium text-gray-600">
          전체 {formatNumber(inventory?.totalCompanies)}개사
        </span>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onBackfill}
          disabled={savingKey === '__backfill__'}
          className="rounded-lg bg-gray-900 px-3 py-2 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:bg-gray-300"
        >
          {savingKey === '__backfill__' ? 'DB 저장 중' : '현재 분류 DB 저장'}
        </button>
        {status && <span className="text-xs text-gray-500">{status}</span>}
      </div>

      <div className="mt-4 grid gap-2 sm:grid-cols-4">
        <AdminCompanyReviewMetric label="검토필요" value={summary.reviewNeeded} tone="rose" />
        <AdminCompanyReviewMetric label="미분류" value={summary.unknown} tone="gray" />
        <AdminCompanyReviewMetric label="충돌 가능" value={summary.conflicts} tone="amber" />
        <AdminCompanyReviewMetric label="낮은 신뢰도" value={summary.lowConfidence} tone="blue" />
      </div>

      <div className="mt-4 space-y-3">
        {groups.length === 0 ? (
          <p className="py-4 text-sm text-gray-500">분류할 기업 데이터가 아직 없어.</p>
        ) : (
          groups.map(group => (
            <details key={group.id} className="rounded-lg border border-gray-100 bg-gray-50">
              <summary className="flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-sm">
                <span className="font-medium text-gray-800">{group.label}</span>
                <span className="text-xs text-gray-500">{formatNumber(group.companies.length)}개사 / 공고 {formatNumber(group.jobCount)}개</span>
              </summary>
              <div className="max-h-96 overflow-y-auto border-t border-gray-100 bg-white">
                {group.companies.map(company => (
                  <div key={`${group.id}-${company.company}`} className="border-b border-gray-50 px-3 py-2 text-xs last:border-b-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium text-gray-800">{company.company}</span>
                      <CompanyReviewStatusBadge status={company.status} />
                      <span className="text-gray-400">공고 {formatNumber(company.count)}개</span>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {company.ids.map(id => (
                        <span key={id} className="rounded bg-gray-100 px-1.5 py-0.5 text-[11px] text-gray-500">
                          {COMPANY_CATEGORY_LABELS[id] || id}
                        </span>
                      ))}
                      <span className="rounded bg-white px-1.5 py-0.5 text-[11px] text-gray-400 ring-1 ring-gray-100">
                        신뢰도 {formatNumber(company.confidence)}%
                      </span>
                    </div>
                    {company.reason && (
                      <p className="mt-1 text-gray-500">{company.reason}</p>
                    )}
                    {(company.evidence || []).length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {company.evidence.slice(0, 3).map((item, index) => (
                          <span key={`${company.company}-evidence-${index}`} className="rounded bg-blue-50 px-1.5 py-0.5 text-[11px] text-blue-700">
                            {item.source}: {COMPANY_CATEGORY_LABELS[item.category] || item.category}
                          </span>
                        ))}
                      </div>
                    )}
                    {company.sample && (
                      <p className="mt-1 truncate text-gray-400">{company.sample}</p>
                    )}
                    <AdminCompanyClassificationEditor
                      company={company}
                      saving={savingKey === company.key}
                      onSave={onSaveCompany}
                    />
                  </div>
                ))}
              </div>
            </details>
          ))
        )}
      </div>
    </section>
  );
}

function AdminCompanyClassificationEditor({ company, saving, onSave }) {
  const [primary, setPrimary] = useState(company.primary || 'unknown');
  const [categories, setCategories] = useState(() => normalizeCompanyCategories(company.ids, company.primary));
  const [locked, setLocked] = useState(Boolean(company.locked));
  const [aliasesText, setAliasesText] = useState((company.aliases || []).join(', '));

  useEffect(() => {
    setPrimary(company.primary || 'unknown');
    setCategories(normalizeCompanyCategories(company.ids, company.primary));
    setLocked(Boolean(company.locked));
    setAliasesText((company.aliases || []).join(', '));
  }, [company.key, company.primary, company.locked, JSON.stringify(company.ids || []), JSON.stringify(company.aliases || [])]);

  function toggleCategory(id) {
    setCategories(prev => {
      const set = new Set(prev);
      if (set.has(id)) set.delete(id);
      else set.add(id);
      set.add(primary);
      return normalizeCompanyCategories(Array.from(set), primary);
    });
  }

  function handlePrimaryChange(event) {
    const nextPrimary = event.target.value;
    setPrimary(nextPrimary);
    setCategories(prev => normalizeCompanyCategories([...prev, nextPrimary], nextPrimary));
  }

  const aliases = aliasesText
    .split(',')
    .map(item => item.trim())
    .filter(Boolean)
    .slice(0, 12);

  return (
    <div className="mt-2 rounded-lg border border-gray-100 bg-gray-50 p-2">
      <div className="grid gap-2 md:grid-cols-[160px_1fr_auto] md:items-start">
        <label className="text-[11px] font-medium text-gray-500">
          대표 분류
          <select
            value={primary}
            onChange={handlePrimaryChange}
            className="mt-1 w-full rounded-md border border-gray-200 bg-white px-2 py-1 text-xs text-gray-800"
          >
            {COMPANY_CATEGORY_EDIT_OPTIONS.map(option => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>
        <div>
          <div className="text-[11px] font-medium text-gray-500">복수 분류</div>
          <div className="mt-1 flex flex-wrap gap-1">
            {COMPANY_CATEGORY_EDIT_OPTIONS.map(option => (
              <button
                key={option.value}
                type="button"
                onClick={() => toggleCategory(option.value)}
                className={`rounded px-2 py-1 text-[11px] ring-1 ${
                  categories.includes(option.value)
                    ? 'bg-gray-900 text-white ring-gray-900'
                    : 'bg-white text-gray-500 ring-gray-200'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
        <label className="flex items-center gap-1.5 pt-5 text-[11px] font-medium text-gray-600">
          <input
            type="checkbox"
            checked={locked}
            onChange={event => setLocked(event.target.checked)}
          />
          잠금
        </label>
      </div>
      <div className="mt-2 grid gap-2 md:grid-cols-[1fr_auto] md:items-end">
        <label className="text-[11px] font-medium text-gray-500">
          별칭
          <input
            value={aliasesText}
            onChange={event => setAliasesText(event.target.value)}
            placeholder="쉼표로 구분"
            className="mt-1 w-full rounded-md border border-gray-200 bg-white px-2 py-1 text-xs text-gray-800"
          />
        </label>
        <button
          type="button"
          disabled={saving}
          onClick={() => onSave(company, {
            primaryCategory: primary,
            categories: normalizeCompanyCategories(categories, primary),
            aliases,
            locked,
          })}
          className="rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:bg-gray-300"
        >
          {saving ? '저장 중' : '분류 저장'}
        </button>
      </div>
    </div>
  );
}

function AdminCompanyReviewMetric({ label, value, tone }) {
  const tones = {
    rose: 'bg-rose-50 text-rose-700',
    gray: 'bg-gray-50 text-gray-700',
    amber: 'bg-amber-50 text-amber-700',
    blue: 'bg-blue-50 text-blue-700',
  };
  return (
    <div className={`rounded-lg px-3 py-2 ${tones[tone] || tones.gray}`}>
      <div className="text-[11px] font-medium">{label}</div>
      <div className="mt-1 text-lg font-semibold">{formatNumber(value)}개사</div>
    </div>
  );
}

function CompanyReviewStatusBadge({ status }) {
  const meta = {
    unknown: { label: '미분류', className: 'bg-rose-50 text-rose-700 ring-rose-100' },
    conflict: { label: '충돌 가능', className: 'bg-amber-50 text-amber-700 ring-amber-100' },
    review_needed: { label: '검토필요', className: 'bg-blue-50 text-blue-700 ring-blue-100' },
    reviewed: { label: '검토완료', className: 'bg-indigo-50 text-indigo-700 ring-indigo-100' },
    auto: { label: '자동분류', className: 'bg-emerald-50 text-emerald-700 ring-emerald-100' },
  };
  const item = meta[status] || meta.review_needed;
  return (
    <span className={`rounded px-1.5 py-0.5 text-[11px] font-medium ring-1 ${item.className}`}>
      {item.label}
    </span>
  );
}

function formatNumber(value) {
  const number = Number(value || 0);
  return Number.isFinite(number) ? number.toLocaleString('ko-KR') : '0';
}

function formatAdminDateTime(value) {
  const time = Date.parse(value || '');
  if (!Number.isFinite(time)) return '시간 정보 없음';
  return new Date(time).toLocaleString('ko-KR', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatSourceCounts(sources = {}) {
  const entries = Object.entries(sources || {})
    .sort((a, b) => Number(b[1] || 0) - Number(a[1] || 0))
    .slice(0, 8);
  if (entries.length === 0) return '소스별 수집량 없음';
  return entries.map(([source, count]) => `${source} ${count}`).join(' · ');
}
