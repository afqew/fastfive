export const SOURCE_OPTIONS = [
  { value: 'wanted', label: '원티드' },
  { value: 'naver', label: '네이버 채용정보' },
  { value: 'jobkorea', label: '잡코리아' },
  { value: 'linkareer', label: '링커리어' },
  { value: 'catch', label: '캐치' },
  { value: 'superookie', label: '슈퍼루키' },
  { value: 'indieswork', label: '인디스워크' },
  { value: 'saramin', label: '사람인' },
  { value: 'remember', label: '리멤버' },
  { value: 'incruit', label: '인크루트' },
  { value: 'jasoseol', label: '자소설닷컴' },
  { value: 'samsung', label: '삼성커리어스' },
  { value: 'lgcareers', label: 'LG Careers' },
  { value: 'lotte', label: 'Lotte Careers' },
  { value: 'navercareers', label: 'NAVER Careers' },
  { value: 'kakaocareers', label: 'Kakao Careers' },
  { value: 'toss', label: 'Toss Careers' },
  { value: 'cj', label: 'CJ Careers' },
  { value: 'skcareers', label: 'SK Careers' },
  { value: 'groupby', label: '그룹바이' },
];

export const SOURCE_LABELS = Object.fromEntries(
  SOURCE_OPTIONS.map(option => [option.value, option.label])
);

export const DEFAULT_SEARCH_SETTINGS = {
  sources: ['wanted', 'naver', 'jobkorea', 'linkareer', 'catch', 'superookie', 'indieswork', 'saramin', 'incruit', 'remember', 'jasoseol', 'samsung', 'lgcareers', 'lotte', 'navercareers', 'kakaocareers', 'toss', 'cj', 'skcareers', 'groupby'],
  jobKeywords: [],
  locations: [],
  employmentTypes: [],
  careerTypes: ['newcomer', 'any'],
  requiredSkills: [],
  minYears: -1,
  maxYears: 99,
  includeRemote: true,
  includeClosed: false,
  naverMaxPages: 20,
  naverUrls: [],
};
