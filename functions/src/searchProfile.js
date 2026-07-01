const ENTRY_LEVEL_QUERIES = ['인턴', '신입'];
const INTERNSHIP_QUERIES = ['인턴'];

function cleanList(value) {
  return Array.isArray(value)
    ? value.map(item => String(item || '').trim()).filter(Boolean)
    : [];
}

function isInternMode(config = {}) {
  const employmentTypes = cleanList(config.filters?.employmentTypes);
  const careerTypes = cleanList(config.filters?.careerTypes);
  return employmentTypes.some(type => type.includes('인턴')) ||
    careerTypes.some(type => ['newcomer', 'any'].includes(type));
}

function isEntryLevelMode(config = {}) {
  const careerTypes = cleanList(config.filters?.careerTypes);
  if (careerTypes.some(type => ['newcomer', 'any'].includes(type))) return true;
  if (isInternMode(config)) return true;

  const maxYears = Number(config.filters?.maxYears);
  return Number.isFinite(maxYears) && maxYears <= 0;
}

function getSearchKeywords(config = {}) {
  const keywords = cleanList(config.filters?.jobKeywords);
  if (keywords.length > 0) return keywords;
  if (isEntryLevelMode(config)) return ENTRY_LEVEL_QUERIES;
  return [];
}

module.exports = { cleanList, getSearchKeywords, isInternMode, isEntryLevelMode, ENTRY_LEVEL_QUERIES, INTERNSHIP_QUERIES };
