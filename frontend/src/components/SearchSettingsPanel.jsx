import { useEffect, useMemo, useState } from 'react';
import { SOURCE_OPTIONS } from '../jobOptions';

function listToText(value) {
  return Array.isArray(value) ? value.join('\n') : '';
}

function listToInlineText(value) {
  return Array.isArray(value) ? value.join(', ') : '';
}

function textToList(value) {
  return String(value || '')
    .split(/[\n,]/)
    .map(item => item.trim())
    .filter(Boolean);
}

export default function SearchSettingsPanel({ settings, onSave, saving, status, compact = false }) {
  const [draft, setDraft] = useState(() => toDraft(settings));

  useEffect(() => {
    setDraft(toDraft(settings));
  }, [settings]);

  const selectedCount = useMemo(() => draft.sources.length, [draft.sources]);

  function update(key, value) {
    setDraft(prev => ({ ...prev, [key]: value }));
  }

  function toggleSource(source) {
    setDraft(prev => {
      const active = prev.sources.includes(source);
      const sources = active
        ? prev.sources.filter(item => item !== source)
        : [...prev.sources, source];
      return { ...prev, sources };
    });
  }

  function handleSubmit(event) {
    event.preventDefault();
    onSave({
      sources: draft.sources,
      jobKeywords: textToList(draft.jobKeywords),
      locations: textToList(draft.locations),
      employmentTypes: textToList(draft.employmentTypes),
      careerTypes: Array.isArray(draft.careerTypes) ? draft.careerTypes : ['newcomer', 'any'],
      requiredSkills: textToList(draft.requiredSkills),
      minYears: Number(draft.minYears),
      maxYears: Number(draft.maxYears),
      includeRemote: draft.includeRemote,
      includeClosed: draft.includeClosed,
      naverMaxPages: Number(draft.naverMaxPages),
      naverUrls: textToList(draft.naverUrls),
    });
  }

  return (
    <section className={compact ? 'relative' : 'mb-5'}>
      <details className={compact ? 'relative' : 'bg-white border border-gray-200 rounded-xl overflow-hidden'}>
        <summary className={compact
          ? 'cursor-pointer list-none text-xs border border-gray-200 rounded-lg px-3 py-1.5 hover:bg-gray-50 text-gray-600 bg-white'
          : 'cursor-pointer list-none px-4 py-3 flex items-center justify-between gap-3'
        }>
          {compact ? (
            <span className="font-medium">수집 조건</span>
          ) : (
          <div>
            <h2 className="text-sm font-semibold text-gray-900">수집 조건</h2>
            <p className="text-xs text-gray-400 mt-0.5">
              {selectedCount}개 소스 · {formatCareerRange(draft.minYears, draft.maxYears)}
            </p>
          </div>
          )}
          {!compact && <span className="text-xs text-blue-600 font-medium">설정</span>}
        </summary>

        <form
          onSubmit={handleSubmit}
          className={compact
            ? 'absolute right-0 top-full mt-2 z-40 w-[min(92vw,900px)] max-h-[calc(100vh-96px)] overflow-y-auto rounded-xl border border-gray-200 bg-white p-4 shadow-xl'
            : 'border-t border-gray-100 p-4'
          }
        >
          {compact && (
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-gray-900">수집 조건</h2>
                <p className="text-xs text-gray-400 mt-0.5">
                  {selectedCount}개 소스 · {formatCareerRange(draft.minYears, draft.maxYears)}
                </p>
              </div>
              {status && <span className="text-xs text-gray-400">{status}</span>}
            </div>
          )}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">소스</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-2">
                {SOURCE_OPTIONS.map(source => (
                  <label key={source.value} className="flex items-center gap-2 text-sm text-gray-700">
                    <input
                      type="checkbox"
                      checked={draft.sources.includes(source.value)}
                      onChange={() => toggleSource(source.value)}
                      className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                    />
                    {source.label}
                  </label>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <Field label="직무 키워드">
                <textarea
                  value={draft.jobKeywords}
                  onChange={event => update('jobKeywords', event.target.value)}
                  rows={4}
                  className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-300"
                />
              </Field>
              <Field label="지역">
                <input
                  value={draft.locations}
                  onChange={event => update('locations', event.target.value)}
                  className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-300"
                />
              </Field>
              <Field label="직무 태그">
                <input
                  value={draft.requiredSkills}
                  onChange={event => update('requiredSkills', event.target.value)}
                  className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-300"
                />
              </Field>
            </div>

            <div className="space-y-3">
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">경력</p>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    value={draft.minYears}
                    onChange={event => update('minYears', event.target.value)}
                    className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-300"
                  />
                  <input
                    type="number"
                    value={draft.maxYears}
                    onChange={event => update('maxYears', event.target.value)}
                    className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-300"
                  />
                </div>
              </div>

              <Field label="고용형태">
                <input
                  value={draft.employmentTypes}
                  onChange={event => update('employmentTypes', event.target.value)}
                  className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-300"
                />
              </Field>

              <Field label="네이버 채용정보 URL">
                <textarea
                  value={draft.naverUrls}
                  onChange={event => update('naverUrls', event.target.value)}
                  rows={3}
                  className="w-full text-xs border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-300"
                />
              </Field>

              <div className="flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-2 text-sm text-gray-700">
                  <input
                    type="checkbox"
                    checked={draft.includeRemote}
                    onChange={event => update('includeRemote', event.target.checked)}
                    className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  />
                  원격 포함
                </label>
                <label className="flex items-center gap-2 text-sm text-gray-700">
                  <input
                    type="checkbox"
                    checked={draft.includeClosed}
                    onChange={event => update('includeClosed', event.target.checked)}
                    className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  />
                  마감 포함
                </label>
              </div>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-end gap-3">
            {!compact && status && <span className="text-xs text-gray-400">{status}</span>}
            <button
              type="submit"
              disabled={saving}
              className="text-sm bg-blue-600 text-white rounded-lg px-4 py-2 font-medium hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? '저장 중' : '저장'}
            </button>
          </div>
        </form>
      </details>
    </section>
  );
}

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">{label}</span>
      {children}
    </label>
  );
}

function toDraft(settings) {
  return {
    sources: Array.isArray(settings.sources) ? settings.sources : [],
    jobKeywords: listToText(settings.jobKeywords),
    locations: listToInlineText(settings.locations),
    employmentTypes: listToInlineText(settings.employmentTypes),
    careerTypes: Array.isArray(settings.careerTypes) ? settings.careerTypes : ['newcomer', 'any'],
    requiredSkills: listToInlineText(settings.requiredSkills),
    minYears: settings.minYears ?? -1,
    maxYears: settings.maxYears ?? 99,
    includeRemote: settings.includeRemote ?? true,
    includeClosed: settings.includeClosed ?? false,
    naverMaxPages: settings.naverMaxPages ?? 5,
    naverUrls: listToText(settings.naverUrls),
  };
}

function formatCareerRange(minYears, maxYears) {
  const min = Number(minYears);
  const max = Number(maxYears);
  if (min <= -1 && max >= 99) return '경력 제한 없음';
  return `경력 ${minYears}~${maxYears}년`;
}
