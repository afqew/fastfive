export function ViewTabs({ viewMode, favoriteCount, hiddenCount, onChange }) {
  const options = [
    { id: 'all', label: '전체 공고' },
    { id: 'today', label: '오늘 새 공고' },
    { id: 'favorites', label: `저장한 공고 ${favoriteCount}` },
    { id: 'resume', label: '이력 마스터' },
    { id: 'hidden', label: `숨긴 공고 ${hiddenCount}` },
    { id: 'companies', label: '관심기업' },
    { id: 'calendar', label: '마감 캘린더' },
  ];

  return (
    <div className="flex max-w-full overflow-x-auto rounded-lg border border-gray-200 bg-gray-50 p-0.5">
      {options.map(option => {
        const active = viewMode === option.id;
        return (
          <button
            key={option.id}
            type="button"
            onClick={() => onChange(option.id)}
            className={`shrink-0 text-xs px-3 py-1.5 rounded-md transition-colors ${
              active
                ? 'bg-white text-gray-900 shadow-sm'
                : 'text-gray-500 hover:text-gray-800'
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
