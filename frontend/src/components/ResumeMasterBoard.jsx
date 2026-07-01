import { normalizeExperienceCards, normalizeResumeMaster, normalizeTextList } from '../resumeMasterUtils';

export default function ResumeMasterBoard({ resume, saving, status, uploadState, onChange, onSave, onUploadPdf }) {
  const normalized = normalizeResumeMaster(resume);
  const profile = normalized.profile;

  function patchProfile(field, value) {
    onChange({ ...normalized, profile: { ...profile, [field]: value } });
  }

  function patchList(field, value) {
    onChange({ ...normalized, [field]: normalizeTextList(value) });
  }

  function addExperience(draft = false) {
    const next = {
      id: `exp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      category: draft ? 'PDF 초안' : '직접 입력',
      title: '',
      organization: '',
      period: '',
      role: '',
      situation: '',
      task: '',
      action: '',
      result: '',
      metrics: '',
      skills: [],
      evidence: '',
      essayUses: [],
      draft,
    };
    onChange({ ...normalized, experiences: [...normalized.experiences, next] });
  }

  function updateExperience(id, patch) {
    onChange({
      ...normalized,
      experiences: normalized.experiences.map(item => (
        item.id === id ? normalizeExperienceCards([{ ...item, ...patch }])[0] : item
      )),
    });
  }

  function removeExperience(id) {
    onChange({
      ...normalized,
      experiences: normalized.experiences.filter(item => item.id !== id),
    });
  }

  function acceptDraft(draft) {
    const accepted = normalizeExperienceCards([{ ...draft, id: `exp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, draft: false }])[0];
    onChange({
      ...normalized,
      experiences: [...normalized.experiences, accepted],
      draftExperiences: normalized.draftExperiences.filter(item => item.id !== draft.id),
    });
  }

  function removeDraft(id) {
    onChange({
      ...normalized,
      draftExperiences: normalized.draftExperiences.filter(item => item.id !== id),
    });
  }

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-gray-200 bg-white p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-gray-900">이력 마스터</h2>
            <p className="mt-1 text-sm text-gray-500">AI가 지원 전략을 만들 때 쓸 원본 재료야. 사실/근거/추정을 분리해서 저장해.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <label className="cursor-pointer rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-600 hover:bg-gray-50">
              PDF 넣기
              <input
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                onChange={event => {
                  const file = event.target.files?.[0];
                  if (file) onUploadPdf?.(file);
                  event.target.value = '';
                }}
              />
            </label>
            <button
              type="button"
              onClick={onSave}
              disabled={saving}
              className="rounded-lg bg-gray-900 px-3 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:bg-gray-300"
            >
              {saving ? '저장 중' : '저장'}
            </button>
          </div>
        </div>

        {status && <p className="mt-3 rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-700">{status}</p>}
        {uploadState && (
          <div className="mt-3 rounded-lg bg-gray-50 p-3">
            <div className="mb-1 flex justify-between text-xs text-gray-500">
              <span>{uploadState.fileName}</span>
              <span>{uploadState.status === 'error' ? '실패' : `${uploadState.percent || 0}%`}</span>
            </div>
            {uploadState.status !== 'error' && (
              <div className="h-1.5 overflow-hidden rounded-full bg-gray-200">
                <div className="h-full rounded-full bg-blue-500" style={{ width: `${uploadState.percent || 0}%` }} />
              </div>
            )}
            <p className={`mt-1 text-xs ${uploadState.status === 'error' ? 'text-red-500' : 'text-gray-500'}`}>{uploadState.message}</p>
          </div>
        )}
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-gray-200 bg-white p-4">
          <h3 className="text-sm font-semibold text-gray-900">지원 방향</h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <ResumeInput label="학교/전공" value={`${profile.school || ''}${profile.major ? ` / ${profile.major}` : ''}`} onChange={value => {
              const [school, major = ''] = value.split('/').map(item => item.trim());
              onChange({ ...normalized, profile: { ...profile, school, major } });
            }} />
            <ResumeInput label="학년/상태" value={profile.year} onChange={value => patchProfile('year', value)} />
            <ResumeInput label="희망 직무" value={profile.targetRoles} onChange={value => patchProfile('targetRoles', value)} />
            <ResumeInput label="제외 직무" value={profile.excludedRoles} onChange={value => patchProfile('excludedRoles', value)} />
            <ResumeInput label="가능 기간" value={profile.availablePeriod} onChange={value => patchProfile('availablePeriod', value)} />
            <ResumeInput label="선호 지역" value={profile.preferredLocations} onChange={value => patchProfile('preferredLocations', value)} />
          </div>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-4">
          <h3 className="text-sm font-semibold text-gray-900">AI가 참고할 강점/보완점</h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <ResumeTextArea label="강점" value={normalized.strengths.join('\n')} onChange={value => patchList('strengths', value)} />
            <ResumeTextArea label="보완점/주의점" value={normalized.gaps.join('\n')} onChange={value => patchList('gaps', value)} />
          </div>
        </div>
      </section>

      {normalized.draftExperiences.length > 0 && (
        <section className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <h3 className="text-sm font-semibold text-amber-900">PDF에서 뽑은 이력 초안</h3>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            {normalized.draftExperiences.map(draft => (
              <div key={draft.id} className="rounded-lg border border-amber-200 bg-white p-3">
                <p className="text-xs text-amber-600">{draft.category}</p>
                <p className="mt-1 text-sm font-semibold text-gray-900">{draft.title}</p>
                <p className="mt-2 line-clamp-5 whitespace-pre-line text-xs text-gray-500">{draft.evidence || draft.action}</p>
                <div className="mt-3 flex gap-2">
                  <button type="button" onClick={() => acceptDraft(draft)} className="rounded-md bg-gray-900 px-2.5 py-1 text-xs text-white">경험으로 추가</button>
                  <button type="button" onClick={() => removeDraft(draft.id)} className="rounded-md border border-gray-200 px-2.5 py-1 text-xs text-gray-500">버리기</button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="rounded-xl border border-gray-200 bg-white p-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-900">확정 경험 카드</h3>
          <button type="button" onClick={() => addExperience(false)} className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-50">경험 추가</button>
        </div>
        <div className="mt-3 space-y-3">
          {normalized.experiences.length === 0 ? (
            <p className="rounded-lg bg-gray-50 py-8 text-center text-sm text-gray-400">아직 확정한 경험 카드가 없어.</p>
          ) : normalized.experiences.map(item => (
            <ExperienceEditor
              key={item.id}
              item={item}
              onChange={patch => updateExperience(item.id, patch)}
              onRemove={() => removeExperience(item.id)}
            />
          ))}
        </div>
      </section>
    </div>
  );
}

function ResumeInput({ label, value, onChange }) {
  return (
    <label className="block text-xs font-medium text-gray-500">
      {label}
      <input
        value={value || ''}
        onChange={event => onChange(event.target.value)}
        className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-300"
      />
    </label>
  );
}

function ResumeTextArea({ label, value, onChange, rows = 4 }) {
  return (
    <label className="block text-xs font-medium text-gray-500">
      {label}
      <textarea
        value={value || ''}
        rows={rows}
        onChange={event => onChange(event.target.value)}
        className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-300"
      />
    </label>
  );
}

function ExperienceEditor({ item, onChange, onRemove }) {
  return (
    <div className="rounded-lg border border-gray-200 bg-gray-50 p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="grid flex-1 gap-3 sm:grid-cols-3">
          <ResumeInput label="경험명" value={item.title} onChange={value => onChange({ title: value })} />
          <ResumeInput label="조직/회사/활동" value={item.organization} onChange={value => onChange({ organization: value })} />
          <ResumeInput label="기간" value={item.period} onChange={value => onChange({ period: value })} />
        </div>
        <button type="button" onClick={onRemove} className="rounded-md border border-gray-200 bg-white px-2 py-1 text-xs text-gray-400 hover:text-red-500">삭제</button>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <ResumeTextArea label="상황/문제" value={item.situation} rows={3} onChange={value => onChange({ situation: value })} />
        <ResumeTextArea label="내 역할/목표" value={item.task || item.role} rows={3} onChange={value => onChange({ task: value, role: value })} />
        <ResumeTextArea label="내가 한 행동" value={item.action} rows={4} onChange={value => onChange({ action: value })} />
        <ResumeTextArea label="결과/배운 점" value={item.result} rows={4} onChange={value => onChange({ result: value })} />
        <ResumeInput label="수치/증거" value={item.metrics} onChange={value => onChange({ metrics: value })} />
        <ResumeInput label="역량 태그" value={(item.skills || []).join(', ')} onChange={value => onChange({ skills: normalizeTextList(value) })} />
        <ResumeInput label="쓸 수 있는 자소서 문항" value={(item.essayUses || []).join(', ')} onChange={value => onChange({ essayUses: normalizeTextList(value) })} />
        <ResumeInput label="근거 메모" value={item.evidence} onChange={value => onChange({ evidence: value })} />
      </div>
    </div>
  );
}
