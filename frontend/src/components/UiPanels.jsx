export function SnapshotViewerModal({ snapshot, onClose }) {
  return (
    <div className="fixed inset-0 z-50 bg-gray-950/70">
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between gap-3 bg-white px-4 py-3 shadow-sm">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-gray-900">{snapshot.title}</p>
            <p className="text-xs text-gray-400">저장된 공고 페이지 이미지</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-50"
          >
            닫기
          </button>
        </div>
        <div className="flex-1 overflow-auto bg-gray-100 p-4">
          <img
            src={snapshot.url}
            alt={snapshot.title}
            className="mx-auto block max-w-full rounded-lg bg-white shadow"
          />
        </div>
      </div>
    </div>
  );
}

export function HideReasonModal({ job, options = [], onCancel, onConfirm }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/30 px-4">
      <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl">
        <h2 className="text-base font-semibold text-gray-900">왜 숨길까요?</h2>
        <p className="mt-1 line-clamp-2 text-sm text-gray-500">{job.title}</p>
        <div className="mt-4 grid grid-cols-1 gap-2">
          {options.map(option => (
            <button
              key={option.value}
              type="button"
              onClick={() => onConfirm(option.value)}
              className="rounded-lg border border-gray-200 px-3 py-2 text-left text-sm text-gray-700 hover:border-blue-200 hover:bg-blue-50"
            >
              {option.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="mt-4 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-500 hover:bg-gray-50"
        >
          취소
        </button>
      </div>
    </div>
  );
}

export function SearchBar({ keyword, onKeywordChange, onClear }) {
  function handleSubmit(event) {
    event.preventDefault();
  }

  return (
    <section className="mb-5 bg-white border border-gray-200 rounded-xl p-4">
      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2">
        <input
          type="search"
          value={keyword}
          onChange={event => onKeywordChange(event.target.value)}
          placeholder="회사, 직무, 지역, 기업유형 검색"
          className="flex-1 text-sm border border-gray-200 rounded-lg px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-blue-300"
        />
        <div className="flex gap-2">
          {keyword && (
            <button
              type="button"
              onClick={onClear}
              className="text-sm border border-gray-200 rounded-lg px-4 py-2.5 text-gray-600 hover:bg-gray-50"
            >
              지우기
            </button>
          )}
          <button
            type="submit"
            className="text-sm bg-gray-900 text-white rounded-lg px-5 py-2.5 font-medium hover:bg-gray-800"
          >
            검색
          </button>
        </div>
      </form>
    </section>
  );
}

export function PageControls({ pageNumber, hasPrevious, hasNext, loading, onPrevious, onNext, compact = false }) {
  return (
    <div className={`flex items-center justify-center gap-2 ${compact ? '' : 'mt-6'}`}>
      <button
        type="button"
        onClick={onPrevious}
        disabled={!hasPrevious || loading}
        className="text-sm border border-gray-200 rounded-lg px-3 py-1.5 bg-white text-gray-600 hover:border-blue-300 hover:text-blue-700 disabled:opacity-40 disabled:hover:border-gray-200 disabled:hover:text-gray-600"
      >
        이전
      </button>
      <span className="text-xs text-gray-400 min-w-12 text-center">
        {pageNumber}페이지
      </span>
      <button
        type="button"
        onClick={onNext}
        disabled={!hasNext || loading}
        className="text-sm border border-gray-200 rounded-lg px-3 py-1.5 bg-white text-gray-600 hover:border-blue-300 hover:text-blue-700 disabled:opacity-40 disabled:hover:border-gray-200 disabled:hover:text-gray-600"
      >
        {loading ? '로딩' : '다음'}
      </button>
    </div>
  );
}

export function LoadingGrid() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
      {Array.from({ length: 9 }).map((_, i) => (
        <div key={i} className="bg-white rounded-xl border border-gray-200 p-5 animate-pulse">
          <div className="h-3 bg-gray-200 rounded w-16 mb-3" />
          <div className="h-4 bg-gray-200 rounded w-3/4 mb-2" />
          <div className="h-5 bg-gray-200 rounded w-full mb-2" />
          <div className="h-3 bg-gray-200 rounded w-1/2" />
        </div>
      ))}
    </div>
  );
}

export function EmptyState({ hasJobs }) {
  return (
    <div className="text-center py-20 text-gray-400">
      {hasJobs ? (
        <>
          <p className="text-2xl mb-2">🔍</p>
          <p className="font-medium">필터 조건에 맞는 공고가 없어요</p>
          <p className="text-sm mt-1">필터를 조정해보세요</p>
        </>
      ) : (
        <>
          <p className="text-2xl mb-2">📭</p>
          <p className="font-medium">아직 수집된 공고가 없어요</p>
          <p className="text-sm mt-1">Functions를 배포하고 크롤링을 실행하면 공고가 여기에 나타나요</p>
        </>
      )}
    </div>
  );
}

export function formatTime(date) {
  const now = new Date();
  const diff = now - date;
  if (diff < 60 * 60 * 1000) return `${Math.floor(diff / 60000)}분 전`;
  if (diff < 24 * 60 * 60 * 1000) return `${Math.floor(diff / 3600000)}시간 전`;
  return `${date.getMonth() + 1}/${date.getDate()} ${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`;
}

