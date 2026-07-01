import { useState } from 'react';
import { COMPANY_CATEGORY_OPTIONS } from '../companyClassifier';
import { INTERN_PERIOD_OPTIONS } from '../internshipPeriod';
import { FILTER_PRESETS, LOCATION_OPTIONS, WORK_SETTING_OPTIONS } from '../locationFilters';

const FILTER_OPTIONS = {
  experience: [
    { value: 'all', label: '경력 전체' },
    { value: '신입', label: '신입' },
    { value: '1~3년', label: '1~3년' },
    { value: '3~5년', label: '3~5년' },
    { value: '5년+', label: '5년+' },
    { value: '경력무관', label: '경력무관' },
    { value: '경력 정보 없음', label: '정보 없음' },
  ],
  employmentType: [
    { value: 'all', label: '고용형태 전체' },
    { value: '정규직', label: '정규직' },
    { value: '계약직', label: '계약직' },
    { value: '인턴', label: '인턴' },
  ],
};

const SKILL_TAGS = ['마케팅', '콘텐츠', '브랜딩', '기획', '전략', 'HR', '인사', '영업', '운영', 'MD', '서비스기획', 'PR', '회계', '재무', '디자인'];

export default function FilterSidebar({ filters, onChange, totalCount }) {
  const [open, setOpen] = useState(false);
  const activeCount = getActiveFilterCount(filters);

  function handleToggle(key, value) {
    if (value === 'all') {
      onChange({ ...filters, [key]: [] });
      return;
    }

    const current = getSelectedValues(filters[key]);
    const next = current.includes(value)
      ? current.filter(item => item !== value)
      : [...current, value];
    onChange({ ...filters, [key]: next });
  }

  function toggleSkill(skill) {
    const current = filters.skills || [];
    const next = current.includes(skill)
      ? current.filter(s => s !== skill)
      : [...current, skill];
    onChange({ ...filters, skills: next });
  }

  function clearAll() {
    onChange({
      ...filters,
      companyCategory: [],
      experience: [],
      location: [],
      workSetting: [],
      employmentType: [],
      internPeriod: [],
      skills: [],
    });
  }

  return (
    <section className="mb-5 bg-white rounded-xl border border-gray-200 p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-gray-900">필터</h2>
          <p className="text-xs text-gray-400 mt-0.5">
            {totalCount}개 공고 {activeCount > 0 ? `· 필터 ${activeCount}개 적용` : '· 중복 선택 가능'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {activeCount > 0 && (
            <button
              onClick={clearAll}
              className="text-xs border border-gray-200 rounded-lg px-3 py-1.5 text-gray-500 hover:bg-gray-50"
            >
              초기화
            </button>
          )}
          <button
            onClick={() => setOpen(value => !value)}
            className="text-xs bg-gray-900 text-white rounded-lg px-3 py-1.5 font-medium hover:bg-gray-800"
          >
            {open ? '필터 접기' : `필터 펼치기${activeCount > 0 ? ` (${activeCount})` : ''}`}
          </button>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-1.5">
        {FILTER_PRESETS.map(preset => (
          <button
            key={preset.id}
            onClick={() => onChange({ ...filters, ...preset.values })}
            className="text-xs border border-gray-200 rounded-lg px-2.5 py-1 text-gray-600 bg-gray-50 hover:border-blue-300 hover:text-blue-700"
          >
            {preset.label}
          </button>
        ))}
      </div>

      {open && (
        <div className="mt-4 border-t border-gray-100 pt-4">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {/* 기업유형 */}
          <FilterGroup
            label="기업유형"
            options={COMPANY_CATEGORY_OPTIONS}
            value={filters.companyCategory}
            onChange={v => handleToggle('companyCategory', v)}
          />

          {/* 인턴기간 */}
          <FilterGroup
            label="인턴기간"
            options={INTERN_PERIOD_OPTIONS}
            value={filters.internPeriod}
            onChange={v => handleToggle('internPeriod', v)}
          />

          {/* 경력 */}
          <FilterGroup
            label="경력"
            options={FILTER_OPTIONS.experience}
            value={filters.experience}
            onChange={v => handleToggle('experience', v)}
          />

          {/* 지역 */}
          <FilterGroup
            label="지역"
            options={LOCATION_OPTIONS}
            value={filters.location}
            onChange={v => handleToggle('location', v)}
          />

          {/* 근무방식 */}
          <FilterGroup
            label="근무방식"
            options={WORK_SETTING_OPTIONS}
            value={filters.workSetting}
            onChange={v => handleToggle('workSetting', v)}
          />

          {/* 고용형태 */}
          <FilterGroup
            label="고용형태"
            options={FILTER_OPTIONS.employmentType}
            value={filters.employmentType}
            onChange={v => handleToggle('employmentType', v)}
          />
          </div>

          {/* 직무 태그 (다중선택) */}
          <div className="mt-4">
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">직무 태그</p>
            <div className="flex flex-wrap gap-1.5">
              {SKILL_TAGS.map(skill => {
                const active = (filters.skills || []).includes(skill);
                return (
                  <button
                    key={skill}
                    onClick={() => toggleSkill(skill)}
                    className={`text-xs px-2.5 py-1 rounded-lg border transition-colors ${
                      active ? 'bg-blue-500 text-white border-blue-500' : 'bg-gray-50 text-gray-600 border-gray-200 hover:border-blue-300'
                    }`}
                  >
                    {skill}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function FilterGroup({ label, options, value, onChange }) {
  const selected = getSelectedValues(value);

  return (
    <div>
      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">{label}</p>
      <div className="flex flex-wrap gap-1.5">
        {options.map(opt => {
          const active = opt.value === 'all'
            ? selected.length === 0
            : selected.includes(opt.value);

          return (
            <button
              key={opt.value}
              onClick={() => onChange(opt.value)}
              className={`text-xs px-2.5 py-1 rounded-lg border transition-colors ${
                active
                  ? 'bg-blue-500 text-white border-blue-500 font-medium'
                  : 'bg-gray-50 text-gray-600 border-gray-200 hover:border-blue-300'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function getActiveFilterCount(filters) {
  let count = 0;
  count += getSelectedValues(filters.companyCategory).length;
  count += getSelectedValues(filters.experience).length;
  count += getSelectedValues(filters.location).length;
  count += getSelectedValues(filters.workSetting).length;
  count += getSelectedValues(filters.employmentType).length;
  count += getSelectedValues(filters.internPeriod).length;
  count += (filters.skills || []).length;
  return count;
}

function getSelectedValues(value) {
  if (Array.isArray(value)) return value.filter(item => item && item !== 'all');
  if (!value || value === 'all') return [];
  return [value];
}
