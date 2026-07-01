import { getDisplayCompanyName } from '../companyClassifier';
import { buildMonthlyCalendar } from '../calendarUtils';

export default function CalendarBoard({ jobs, onOpenJob }) {
  const calendar = buildMonthlyCalendar(jobs);

  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4">
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-gray-900">{calendar.label}</h2>
          <p className="mt-1 text-sm text-gray-500">
            {calendar.eventCount > 0
              ? '저장한 공고의 마감일, 지원 예정일, 면접일, 결과 예정일을 모아봤어요.'
              : '이번 달에 표시할 저장 공고 일정이 아직 없어요.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="rounded-md bg-red-50 px-2 py-1 text-red-700">마감</span>
          <span className="rounded-md bg-amber-50 px-2 py-1 text-amber-700">지원예정</span>
          <span className="rounded-md bg-violet-50 px-2 py-1 text-violet-700">면접</span>
          <span className="rounded-md bg-blue-50 px-2 py-1 text-blue-700">결과</span>
        </div>
      </div>

      <div className="grid grid-cols-7 border-l border-t border-gray-200 text-center text-xs font-medium text-gray-400">
        {['일', '월', '화', '수', '목', '금', '토'].map(day => (
          <div key={day} className="border-b border-r border-gray-200 bg-gray-50 py-2">{day}</div>
        ))}
      </div>
      <div className="grid grid-cols-7 border-l border-gray-200">
        {calendar.days.map(day => (
          <div
            key={day.key}
            className={`min-h-32 border-b border-r border-gray-200 p-2 ${day.inMonth ? 'bg-white' : 'bg-gray-50 text-gray-300'}`}
          >
            <div className="mb-1 flex items-center justify-between">
              <span className={`text-xs font-medium ${day.isToday ? 'flex h-6 w-6 items-center justify-center rounded-full bg-gray-900 text-white' : 'text-gray-500'}`}>
                {day.date.getDate()}
              </span>
              {day.events.length > 0 && (
                <span className="text-[11px] text-gray-300">{day.events.length}</span>
              )}
            </div>
            <div className="space-y-1">
              {day.events.slice(0, 4).map(event => (
                <button
                  key={`${event.type}-${event.job.favoriteKey || event.job._docId || event.job.id}-${event.dateKey}`}
                  type="button"
                  onClick={() => onOpenJob?.(event.job)}
                  className={`block w-full truncate rounded px-1.5 py-1 text-left text-[11px] leading-tight ${getCalendarEventClass(event.type)}`}
                  title={`${event.label}: ${getDisplayCompanyName(event.job)} ${event.job.title || ''}`}
                >
                  {event.label} · {getDisplayCompanyName(event.job)}
                </button>
              ))}
              {day.events.length > 4 && (
                <p className="text-[11px] text-gray-400">+{day.events.length - 4}개</p>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function getCalendarEventClass(type) {
  if (type === 'deadline') return 'bg-red-50 text-red-700 hover:bg-red-100';
  if (type === 'result') return 'bg-blue-50 text-blue-700 hover:bg-blue-100';
  if (type === 'planned') return 'bg-amber-50 text-amber-700 hover:bg-amber-100';
  if (type === 'interview') return 'bg-violet-50 text-violet-700 hover:bg-violet-100';
  return 'bg-gray-100 text-gray-600 hover:bg-gray-200';
}
