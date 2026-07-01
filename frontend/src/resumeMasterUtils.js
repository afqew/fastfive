export function getDefaultResumeMaster() {
  return {
    profile: {
      name: '',
      school: '',
      major: '',
      year: '',
      targetRoles: '마케팅, 콘텐츠, 기획, 영업/AE, HR, 운영 등 문과 직무',
      excludedRoles: '개발직무',
      preferredCompanies: '대기업, 유망 스타트업, 외국계',
      availablePeriod: '여름방학 인턴',
      preferredLocations: '서울/수도권',
    },
    strengths: [],
    gaps: [],
    experiences: [],
    draftExperiences: [],
    sourceDocuments: [],
    parsedSections: [],
    rawResumeText: '',
    updatedAt: '',
  };
}

export function normalizeResumeMaster(resume = {}) {
  const defaults = getDefaultResumeMaster();
  return {
    ...defaults,
    ...resume,
    profile: { ...defaults.profile, ...(resume.profile || {}) },
    strengths: normalizeTextList(resume.strengths),
    gaps: normalizeTextList(resume.gaps),
    experiences: normalizeExperienceCards(resume.experiences),
    draftExperiences: normalizeExperienceCards(resume.draftExperiences).map(item => ({ ...item, draft: true })),
    sourceDocuments: Array.isArray(resume.sourceDocuments) ? resume.sourceDocuments : [],
    parsedSections: Array.isArray(resume.parsedSections) ? resume.parsedSections : [],
    rawResumeText: resume.rawResumeText || '',
  };
}

export function normalizeExperienceCards(items = []) {
  return (Array.isArray(items) ? items : [])
    .map((item, index) => ({
      id: item.id || `exp_${Date.now()}_${index}_${Math.random().toString(36).slice(2, 6)}`,
      category: item.category || '',
      title: item.title || '',
      organization: item.organization || '',
      period: item.period || '',
      role: item.role || '',
      situation: item.situation || '',
      task: item.task || '',
      action: item.action || '',
      result: item.result || '',
      metrics: item.metrics || '',
      skills: normalizeTextList(item.skills),
      evidence: item.evidence || '',
      essayUses: normalizeTextList(item.essayUses),
      source: item.source || '',
      draft: Boolean(item.draft),
    }))
    .filter(item => item.title || item.organization || item.action || item.result || item.evidence);
}

export function normalizeTextList(value) {
  if (Array.isArray(value)) return value.map(item => String(item || '').trim()).filter(Boolean);
  return String(value || '')
    .split(/[,;\n]/)
    .map(item => item.trim())
    .filter(Boolean);
}

export function buildResumeDraftFromText(text, sourceName) {
  const lines = String(text || '')
    .split(/\n|(?<=\.)\s+(?=[가-힣A-Z])/)
    .map(line => line.replace(/\s+/g, ' ').trim())
    .filter(line => line.length >= 2);
  const sections = splitResumeSections(lines);
  const experiences = sections
    .filter(section => /경력|경험|활동|프로젝트|인턴|대외|공모|수상|교육|동아리|아르바이트|알바/i.test(section.title))
    .flatMap(section => chunkExperienceDrafts(section, sourceName));

  if (experiences.length === 0 && lines.length > 0) {
    experiences.push({
      id: `draft_${Date.now()}_0`,
      category: 'PDF 추출',
      title: 'PDF에서 추출한 이력 초안',
      organization: '',
      period: '',
      role: '',
      situation: '',
      task: '',
      action: lines.slice(0, 10).join('\n'),
      result: '',
      metrics: '',
      skills: [],
      evidence: lines.slice(0, 20).join('\n'),
      essayUses: ['직무역량', '지원동기', '경험 정리'],
      source: sourceName,
      draft: true,
    });
  }

  return { sections, experiences };
}

function splitResumeSections(lines) {
  const headingPattern = /^(학력|교육|경력|경험|프로젝트|대외활동|활동|수상|자격|어학|스킬|기술|포트폴리오|자기소개|소개|기타)/i;
  const sections = [];
  let current = { title: '전체', lines: [] };
  for (const line of lines) {
    if (headingPattern.test(line) && current.lines.length > 0) {
      sections.push(current);
      current = { title: line.slice(0, 40), lines: [] };
    } else {
      current.lines.push(line);
    }
  }
  if (current.lines.length > 0) sections.push(current);
  return sections.map(section => ({
    ...section,
    text: section.lines.join('\n'),
  }));
}

function chunkExperienceDrafts(section, sourceName) {
  const chunks = [];
  const buffer = [];
  section.lines.forEach(line => {
    const looksLikeNewItem = /(\d{4}[.\-/년]|\d{2}[.\-/])/.test(line) && buffer.length >= 3;
    if (looksLikeNewItem) {
      chunks.push([...buffer]);
      buffer.length = 0;
    }
    buffer.push(line);
  });
  if (buffer.length > 0) chunks.push(buffer);

  return chunks.slice(0, 12).map((lines, index) => ({
    id: `draft_${Date.now()}_${index}_${Math.random().toString(36).slice(2, 6)}`,
    category: section.title,
    title: guessExperienceTitle(lines, section.title),
    organization: '',
    period: guessPeriod(lines.join(' ')),
    role: '',
    situation: '',
    task: '',
    action: lines.join('\n'),
    result: '',
    metrics: guessMetrics(lines.join(' ')),
    skills: guessSkills(lines.join(' ')),
    evidence: lines.join('\n'),
    essayUses: guessEssayUses(lines.join(' ')),
    source: sourceName,
    draft: true,
  }));
}

function guessExperienceTitle(lines, fallback) {
  return (lines.find(line => line.length <= 60) || fallback || '이력 초안').slice(0, 80);
}

function guessPeriod(text) {
  return text.match(/\d{4}[.\-/년]\s*\d{0,2}[월.]?\s*[~-]\s*(?:\d{4}[.\-/년]\s*)?\d{0,2}[월.]?/)?.[0] || '';
}

function guessMetrics(text) {
  return (text.match(/(?:\d+(?:\.\d+)?\s*%|\d+\s*(?:명|회|건|개|원|만원|억원|위|점|시간))/g) || []).slice(0, 8).join(', ');
}

function guessSkills(text) {
  const skillMap = ['기획', '마케팅', '콘텐츠', 'SNS', '데이터', '분석', '리서치', '영업', '제휴', '운영', '커뮤니케이션', '디자인', '엑셀', 'PPT'];
  return skillMap.filter(skill => text.toLowerCase().includes(skill.toLowerCase()));
}

function guessEssayUses(text) {
  const uses = [];
  if (/협업|팀|갈등|소통/.test(text)) uses.push('협업/갈등');
  if (/문제|개선|해결|성과/.test(text)) uses.push('문제해결');
  if (/지원|관심|동기|산업/.test(text)) uses.push('지원동기');
  if (/직무|역량|분석|기획|마케팅|영업|운영/.test(text)) uses.push('직무역량');
  return uses.length ? uses : ['경험 정리'];
}

