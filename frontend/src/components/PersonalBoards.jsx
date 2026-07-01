export function InterestedCompaniesBoard({
  companies = [],
  companyInput = '',
  onInputChange,
  onAdd,
  onRemove,
}) {
  function handleSubmit(event) {
    event.preventDefault();
    onAdd?.();
  }

  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-gray-900">관심 기업</h2>
          <p className="mt-1 text-sm text-gray-500">
            추천순에서 더 보고 싶은 회사를 여기에 넣어두면 해당 회사 공고가 조금 더 올라와.
          </p>
        </div>
        <span className="rounded-lg bg-gray-50 px-3 py-1.5 text-xs text-gray-500">
          {companies.length}개
        </span>
      </div>

      <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-2 sm:flex-row">
        <input
          value={companyInput}
          onChange={event => onInputChange?.(event.target.value)}
          placeholder="회사명 입력"
          className="flex-1 rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-300"
        />
        <button
          type="submit"
          className="rounded-lg bg-gray-900 px-3 py-2 text-sm font-medium text-white hover:bg-gray-800"
        >
          추가
        </button>
      </form>

      <div className="mt-4 flex flex-wrap gap-2">
        {companies.length === 0 ? (
          <p className="w-full rounded-lg bg-gray-50 py-8 text-center text-sm text-gray-400">
            아직 관심 기업이 없어.
          </p>
        ) : (
          companies.map(company => (
            <span
              key={company}
              className="inline-flex items-center gap-2 rounded-full border border-gray-200 bg-gray-50 px-3 py-1.5 text-sm text-gray-700"
            >
              {company}
              <button
                type="button"
                onClick={() => onRemove?.(company)}
                className="text-gray-400 hover:text-red-500"
                aria-label={`${company} 삭제`}
              >
                x
              </button>
            </span>
          ))
        )}
      </div>
    </section>
  );
}

export function HiddenJobsBoard({ jobs = [], onRestore }) {
  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-gray-900">숨긴 공고</h2>
          <p className="mt-1 text-sm text-gray-500">
            다시 보고 싶은 공고는 복구하면 전체 목록과 추천 계산에 다시 반영돼.
          </p>
        </div>
        <span className="rounded-lg bg-gray-50 px-3 py-1.5 text-xs text-gray-500">
          {jobs.length}개
        </span>
      </div>

      <div className="mt-4 divide-y divide-gray-100">
        {jobs.length === 0 ? (
          <p className="rounded-lg bg-gray-50 py-8 text-center text-sm text-gray-400">
            숨긴 공고가 없어.
          </p>
        ) : (
          jobs.map(job => (
            <article key={job.hiddenKey || job.id || job.url || job.title} className="py-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="text-xs text-gray-400">{job.company || '회사 미정'}</p>
                  <h3 className="mt-1 line-clamp-2 text-sm font-semibold text-gray-900">
                    {job.title || '제목 없음'}
                  </h3>
                  <p className="mt-1 text-xs text-gray-500">
                    {[job.location, job.experience, job.employmentType, job.deadline].filter(Boolean).join(' | ')}
                  </p>
                  {job.hiddenReasonLabel && (
                    <p className="mt-1 text-xs text-gray-400">숨김 이유: {job.hiddenReasonLabel}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onRestore?.(job)}
                  className="shrink-0 rounded-lg border border-gray-200 px-3 py-1.5 text-xs text-gray-600 hover:bg-gray-50"
                >
                  복구
                </button>
              </div>
            </article>
          ))
        )}
      </div>
    </section>
  );
}
