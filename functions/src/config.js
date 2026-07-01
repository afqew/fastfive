// 이 파일만 수정하면 필터 조건 변경 가능
module.exports = {
  sources: [
    'wanted',
    'saramin',
    'naver',
    'jobkorea',
    'linkareer',
    'catch',
    'superookie',
    'indieswork',
    'incruit',
    'remember',
    'jasoseol',
    'samsung',
    'lgcareers',
    'lotte',
    'navercareers',
    'kakaocareers',
    'toss',
    'cj',
    'skcareers',
    'groupby',
  ],

  filters: {
    // 경력 범위 (년수). -1 = 신입 포함
    minYears: -1,
    maxYears: 99,

    // 직무 키워드 - 비워두면 전체 저장 (프론트에서 필터링)
    jobKeywords: [],

    // 지역 - 비워두면 전국 저장
    locations: [],

    // 고용형태 - 비워두면 전체. 신입 정규직까지 놓치지 않도록 경력유형 필터에서 제어한다.
    employmentTypes: [],

    // 경력유형. newcomer=신입/인턴, any=경력무관/신입·경력. experienced는 기본 제외.
    careerTypes: ['newcomer', 'any'],

    // 기술스택 필터 - 비워두면 전체
    requiredSkills: [],

    // 원격 포함 여부
    includeRemote: true,
  },

  // 원티드 직군 ID. null이면 전체 직군에서 수집한다.
  wanted: {
    jobCategoryId: null,
    limit: 100,
    maxItems: 3000,
  },

  // 사람인 검색 URL 파라미터
  saramin: {
    jobType: '',     // 비워두면 전체 직무
    loc_mcd: '',     // 비워두면 전국
    sortType: 'M',   // M = 최신순
    recruitPage: 1,
    recruitPageCount: 40,
    maxPages: 50,
  },

  // 네이버 채용정보 브릿지. 사용자가 프론트에서 붙여 넣은 URL이 있으면
  // 해당 URL의 query/nlu 조건을 그대로 보존해서 API 요청에 사용한다.
  naver: {
    urls: [],
    maxPages: 20,
    includeClosed: false,
  },

  jobkorea: {
    maxPages: 80,
  },

  linkareer: {
    maxPages: 120,
  },

  catch: {
    maxPages: 50,
    pageSize: 200,
  },

  superookie: {
    maxPages: 120,
    pageLength: 50,
  },

  indieswork: {
    maxPages: 80,
  },

  incruit: {
    maxPages: 50,
  },

  remember: {
    maxPages: 100,
  },

  jasoseol: {
    maxPages: 50,
  },

  samsung: {
    maxPages: 10,
  },

  lgcareers: {
    maxItems: 500,
  },

  lotte: {
    maxItems: 300,
  },

  navercareers: {
    maxItems: 300,
  },

  kakaocareers: {
    pageSize: 200,
    maxItems: 300,
  },

  toss: {
    maxItems: 500,
  },

  cj: {
    pageSize: 500,
    maxItems: 500,
  },

  skcareers: {
    maxItems: 500,
  },

  groupby: {
    maxItems: 1800,
    concurrency: 5,
  },
};
