export const COMPANY_CATEGORY_OPTIONS = [
  { value: 'all', label: '기업유형 전체' },
  { value: 'large', label: '대기업/그룹계열' },
  { value: 'startup', label: '유망 스타트업' },
  { value: 'foreign', label: '외국계/글로벌' },
  { value: 'mid', label: '중견/상장/브랜드' },
  { value: 'small', label: '중소기업' },
  { value: 'finance', label: '금융권' },
  { value: 'public', label: '공공기관' },
  { value: 'nonprofit', label: '비영리/협회' },
  { value: 'unknown', label: '검토필요' },
];

export const COMPANY_CATEGORY_META = {
  large: {
    label: '대기업/그룹계열',
    shortLabel: '대기업',
    color: 'bg-blue-50 text-blue-700 border-blue-100',
  },
  startup: {
    label: '유망 스타트업',
    shortLabel: '스타트업',
    color: 'bg-emerald-50 text-emerald-700 border-emerald-100',
  },
  foreign: {
    label: '외국계/글로벌',
    shortLabel: '외국계',
    color: 'bg-violet-50 text-violet-700 border-violet-100',
  },
  mid: {
    label: '중견/상장/브랜드',
    shortLabel: '중견/브랜드',
    color: 'bg-amber-50 text-amber-700 border-amber-100',
  },
  small: {
    label: '중소기업',
    shortLabel: '중소',
    color: 'bg-orange-50 text-orange-700 border-orange-100',
  },
  finance: {
    label: '금융권',
    shortLabel: '금융권',
    color: 'bg-cyan-50 text-cyan-700 border-cyan-100',
  },
  public: {
    label: '공공기관',
    shortLabel: '공공기관',
    color: 'bg-slate-50 text-slate-700 border-slate-100',
  },
  nonprofit: {
    label: '비영리/협회',
    shortLabel: '비영리',
    color: 'bg-lime-50 text-lime-700 border-lime-100',
  },
  unknown: {
    label: '검토필요',
    shortLabel: '검토필요',
    color: 'bg-rose-50 text-rose-700 border-rose-100',
  },
  other: {
    label: '검토필요',
    shortLabel: '검토필요',
    color: 'bg-rose-50 text-rose-700 border-rose-100',
  },
};

const CATEGORY_RULES = {
  large: [
    '삼성', '삼성전자', '삼성물산', '삼성증권', '삼성웰스토리',
    '현대', '현대자동차', '현대차', '현대모비스', '현대케피코', '기아',
    'SK', '에스케이', 'SK텔레콤', 'SK하이닉스', 'SK이노베이션', '애커튼파트너스',
    'LG', '엘지', 'LG전자', 'LG CNS', 'LG경영개발원', 'LG AI연구원',
    '롯데', '롯데글로벌로지스', '대홍기획', '캐논코리아',
    'CJ', '씨제이', 'CJ푸드빌', 'CJ올리브영', 'CJ ENM',
    '네이버', 'NAVER', '네이버랩스', '네이버웹툰', '네이버제트',
    '카카오', '카카오페이', '카카오뱅크', '카카오엔터', '카카오스타일',
    '쿠팡', '우아한형제들', '배달의민족', '넥슨', '넥슨코리아',
    '네오플', '크래프톤', '펄어비스', '네오위즈',
    '포스코', 'GS', '지에스', 'KT', '케이티', '한화', '두산', 'LS', '엘에스',
    '엘에스일렉트릭', 'LS ELECTRIC', 'LIG', '엘아이지', 'BGF', '비지에프로지스',
    '서브원', '한솔', '한솔제지', '한솔섬유', '11번가', 'hy', '에이치와이',
    '42dot', '포티투닷', 'NHN', 'NHN Cloud', 'NIT서비스', '크림', 'KREAM',
    '웅진씽크빅', '금호', '금호석유화학', '한미그룹', '오리온', 'DB김준기문화재단',
  ],
  startup: [
    '토스', '비바리퍼블리카', '토스뱅크', '토스증권', '토스플레이스', '토스페이먼츠', '토스씨엑스',
    '뤼튼', '뤼튼테크놀로지스', '마이리얼트립', '버킷플레이스', '오늘의집',
    '에이블리', '에이블리코퍼레이션', '라포랩스', '퀸잇', '강남언니',
    '모두싸인', '모두닥', '팀스파르타', '코드잇', '캐치테이블', '와드',
    '핀다', '업스테이지', '엘리스', '패스트파이브', '채널코퍼레이션',
    '미소', 'miso', '코딧', '리얼월드', '콘스탄트', '페이타랩',
    '퓨리오사AI', '퓨리오사', '링글', '백패커', '메가존클라우드',
    '앳홈', '스파크플러스', '어댑트', '이오스튜디오', '센랩',
    '크레비스파트너스', '플렉스팀', '엔엑스엔랩스', '기어세컨드',
    '아렌시아', '올리브인터내셔널', '뷰티셀렉션', '비나우', '미미박스',
    '블랭크코퍼레이션', '더그로스', '프리윌린', '플레이브랜즈',
    '아이리스브라이트', '와이즐리', '클래스101', '레몬베이스', '두들린',
    '히든스카우트', '두부', '엔키화이트햇', '누비랩', '인터엑스',
    '아토머스', '마인드카페', '네오심플릭스', '캐시워크', '넛지헬스케어',
    '마카롱팩토리', '윗유', '디노티시아', '슈퍼센트', '넥스트챕터',
    '콘크리트파머스', '앱솔브랩', '비모소프트', '비트망고', '화이트큐브',
    '뉴로핏', '딥엑스', '레브잇', '인티그레이션', '모빌린트', '리보틱스',
    '당근', '당근마켓', '빅파이어게임즈', '고위드', '111퍼센트', '이그니스',
    '아이샵케어', '이노스페이스', '타인에이아이', '메디쿼터스',
    '하이퍼리즘', '에너자이', '씨메스로보틱스', '스마트스코어',
    '넥스트그라운드', '조이라이프', '트웰브랩스', '제논', '소크라에이아이',
    '인라이플', '인핸스', '패스트뷰', '에임드', '키노라이츠', '스퀴즈비츠',
    '하이퍼커넥트', '인플루디오', '골든웨일즈', '딥다이브', '딥오토',
    '라피치', '로아이', '솔탑', '에이베러', '파이브스페이스', '트위니',
    '인이지', '퍼즐원스튜디오', '구름', '페이히어', 'EO STUDIO', '베어로보틱스',
    '에스티씨랩', '바비톡', '룰루랩', '로그프레소', '두핸즈', '품고',
    '누아', '바카티오', '위펀', '비큐에이아이', '맥킨리라이스',
    '글로우업리즈', '위밋모빌리티', '메이킷올', '가제트코리아', '렛유인에듀',
    '리터니티', '트릿지', '클레온', '마야크루', '미리디', '디자인피버',
    '오픈엣지테크놀로지', '마크비전', '바이트랩', '티오더', '비욘드허니컴',
    '보더엑스', '나니아랩스', '구다이글로벌', '코코네', '랜식',
    '매쉬업벤처스', '하이퍼엑셀', '유닛블랙', '마키나락스', '하이템포왈츠',
    '뉴로클', '프로퍼마켓', '리벨리온', '슈퍼브에이아이', '몰로코',
    '마티니 아이오', '마티니아이오',
  ],
  foreign: [
    '루이비통', 'Louis Vuitton', 'LVMH', '로레알', 'Loreal', "L'Oreal", '엘오케이',
    '헨켈', '헨켈코리아', '데카트론', 'Decathlon', '클룩', 'Klook',
    '아마존', 'Amazon', '구글', 'Google', '트립닷컴', 'Trip.com',
    '맨파워', 'Manpower', 'EY', '한영회계법인', 'EY한영',
    '삼일회계법인', 'PwC', '안진회계법인', '딜로이트', 'Deloitte',
    '캐논', 'Canon', '필립모리스', 'Philip Morris', '존슨앤드존슨', 'Johnson',
    '한국피앤지', 'P&G', '나이키', 'Nike', '지멘스', 'Siemens', '틱톡', 'TikTok',
    '아디다스', 'Adidas', '샤넬', 'Chanel', '로레알코리아', 'UL Solutions',
    'Tencent', 'ST마이크로일렉트로닉스', 'Atlas Copco', '아틀라스콥코',
    '바이어스도르프', '라쿠텐', 'Rakuten', '알파사이츠', 'AlphaSights',
    '애플코리아', 'Apple', '맥킨지', 'McKinsey', '맥킨지앤드컴퍼니',
    '모티바코리아', '에어리퀴드', 'Air Liquide', 'ASM', '팔란티어', 'AMD',
  ],
  mid: [
    '에이피알', 'APR', '웹젠', '삼익THK', '삼익티에이치케이', '에어퍼스트',
    '인동에프엔', 'YTN', '와이티엔', 'PTKOREA', '제일기획', '이노션',
    '대학내일', '대학내일ES', '슈피겐코리아', '크레이버코퍼레이션',
    '데이원컴퍼니', '패스트캠퍼스', '더파운더즈', '아이아이컴바인드',
    '무신사', '매드업', '삼구아이앤씨', '아이씨엔그룹', '인크루트',
    '잡코리아', '사람인', '원티드랩', '휴넷', '메가스터디', '야놀자',
    '여기어때', '직방', '컬리', '에코마케팅', '브랜드엑스코퍼레이션',
    'BAT', '비에이티', '경창산업', '피알원', '한국능률협회컨설팅',
    '토리든', '에고이즘', '케이시크릿', '태웅로직스', '셀리맥스',
    '이스트게임즈', '코그', '더존ICT그룹', '유영제약', '보령', '건일제약',
    '씨앤씨인터내셔널', '달바글로벌', '실리콘투', '인동FN', '바이오노트',
    '펑타이그레이터차이나',
    '스킨이데아', '커넥트웨이브', '프로그레스미디어', '위버스마인드',
    '웅진씽크빅', '씨에이치디', '한국리서치', '라텔앤드파트너즈',
    '삼표시멘트', '세정', '에스디바이오센서', '우미건설', '이터널그룹',
    '녹십자웰빙', '루트로닉', '키다리', '레진', '마녀공장', '안랩',
    '신성통상', '진양제약', '환인제약', '한림제약', 'DIG에어가스',
    '파마리서치', '한국후지필름', '롯데마트', '롯데슈퍼', '롯데건설',
    '롯데월드', '롯데하이마트', '롯데이노베이트',
  ],
  finance: [
    '하나은행', '국민은행', 'KB', '케이비', 'KB자산운용', '신한', '신한은행',
    'NH농협은행', '농협은행', 'NH농협캐피탈', '농협캐피탈',
    '우리은행', '카카오페이', '카카오뱅크', '토스', '비바리퍼블리카',
    '토스뱅크', '토스증권', '토스페이먼츠', '토스플레이스', '미래에셋',
    '미래에셋증권', '삼성증권', 'NH투자증권', '한국투자증권',
    '신용보증재단', '신용보증재단중앙회', '주택도시보증공사',
    'PFC', '피에프씨', '현대카드', '롯데카드', '비씨카드',
    '맥쿼리', 'Macquarie', '뱅크샐러드', 'KG이니시스', '코인원',
  ],
  public: [
    '한국교육학술정보원', '조달청', '주택도시보증공사', '우체국시설관리단',
    '한국문화예술위원회', '경기도', '서울시', '서울특별시', '한국콘텐츠진흥원',
    '신용보증재단중앙회', '아산나눔재단', '한국생명존중희망재단',
    '중앙대학교병원', '국민건강보험', '건강보험심사평가원', '한국전력',
    '한국수자원공사', '한국도로공사', '한국관광공사', '한국장학재단',
    '한국보훈복지의료공단', '글로벌녹색성장기구', 'GGGI', '한국보건사회연구원',
    '진천상공회의소', '외교부', '한국환경보전원', '한국마사회시설관리', 'KAIST',
  ],
};

const SOURCE_CATEGORY_RULES = {
  samsung: ['large'],
  lgcareers: ['large'],
  lotte: ['large'],
  navercareers: ['large'],
  kakaocareers: ['large'],
  cj: ['large'],
  skcareers: ['large'],
  toss: ['startup', 'finance'],
};

const SOURCE_FALLBACK_CATEGORY_RULES = {
  wanted: 'startup',
  superookie: 'startup',
  remember: 'startup',
  catch: 'mid',
  saramin: 'mid',
  jobkorea: 'mid',
  incruit: 'mid',
  indieswork: 'mid',
  linkareer: 'mid',
  jasoseol: 'mid',
};

const HEURISTIC_CATEGORY_RULES = [
  {
    category: 'finance',
    keywords: ['은행', '캐피탈', '증권', '자산운용', '카드', '보험', '페이먼츠', '이니시스', '투자', '인베스트'],
  },
  {
    category: 'public',
    keywords: ['공사', '공단', '진흥원', '위원회', '연구원', '보건사회', '상공회의소', '외교부', '공공기관'],
  },
  {
    category: 'mid',
    keywords: ['제약', '바이오', '화학', '건설', '시멘트', '리테일', '미디어', '그룹', '패션', '푸드', '교육', '산업', '전기', '전자', '로지스', '물류', '코스메틱', '뷰티', '시멘트'],
  },
  {
    category: 'startup',
    keywords: ['ai', '랩스', '테크', '로보틱스', '모빌리티', '스튜디오', '소프트', '클라우드', '데이터', '디지털', '플랫폼', '컴퍼니', '헬스케어'],
  },
];

const NON_COMPANY_NAMES = [
  '미국', '인턴', '마케팅', '경영지원', '신사업', 'assistant', '미국인턴',
  '미국인턴캘리포니아', '미국인턴뉴저지', '미국인턴앨라배마', '미국인턴la',
  '미국인턴뉴욕', '미국인턴일리노이', '미국인턴시카고',
  '체험형', '전환형인턴', '채용연계형', '채용전환형', '하계인턴', '동계인턴',
  '콘텐츠', '온라인마케팅', '퍼포먼스마케팅', 'growthmarketing', 'growthmarketer',
  'roboticstransformationconsultantintern', 'ai', 'b2b', 'corpdev', 'axsales',
  '재무회계', '화장품해외인허가', '뷰티디바이스', '글로벌식품유통프랜차이즈기업',
];

const COMPANY_STOPWORDS = [
  '채용', '모집', '공고', '인턴', '신입', '경력', '담당', '직무', '마케팅',
  '영업', '운영', '기획', '지원', 'assistant', 'intern', '체험형', '전환형', '채용연계형',
];

const CATEGORY_CONFIDENCE = {
  source: 95,
  dictionary: 65,
  fallback: 45,
  heuristic: 30,
  unknown: 0,
};

const PRIMARY_PRIORITY = ['large', 'startup', 'foreign', 'public', 'finance', 'mid', 'small', 'nonprofit', 'unknown', 'other'];

export function classifyCompany(job) {
  const companyCandidate = getCompanyCandidate(job);
  const text = normalizeCompanyText([
    job?.company,
    job?.sourceName,
    companyCandidate,
  ].join(' '));
  const ids = new Set();
  const evidence = [];
  const confidenceByCategory = new Map();

  const addCategory = (category, confidence, reason, source = 'local') => {
    const id = category === 'other' ? 'unknown' : category;
    if (!COMPANY_CATEGORY_META[id]) return;
    ids.add(id);
    const previous = confidenceByCategory.get(id) || 0;
    if (confidence > previous) confidenceByCategory.set(id, confidence);
    evidence.push({ source, category: id, confidence, reason });
  };

  for (const source of getJobSources(job)) {
    for (const category of SOURCE_CATEGORY_RULES[source] || []) {
      addCategory(category, CATEGORY_CONFIDENCE.source, `${source} 공식/전용 채용 출처`, source);
    }
  }

  for (const [category, keywords] of Object.entries(CATEGORY_RULES)) {
    const matchedKeyword = keywords.find(keyword => matchesCompanyKeyword(text, keyword));
    if (matchedKeyword) {
      addCategory(category, CATEGORY_CONFIDENCE.dictionary, `회사명 사전 매칭: ${matchedKeyword}`, 'local-dictionary');
    }
  }

  if (!isLikelyNonCompanyName(companyCandidate)) {
    for (const rule of HEURISTIC_CATEGORY_RULES) {
      const matchedKeyword = rule.keywords.find(keyword => matchesCompanyKeyword(text, keyword));
      if (matchedKeyword) {
        addCategory(rule.category, CATEGORY_CONFIDENCE.heuristic, `키워드 추정: ${matchedKeyword}`, 'heuristic');
      }
    }
  }

  if (ids.size === 0) {
    const fallbackCategory = getFallbackCompanyCategory(job, companyCandidate);
    addCategory(
      fallbackCategory || 'unknown',
      fallbackCategory ? CATEGORY_CONFIDENCE.fallback : CATEGORY_CONFIDENCE.unknown,
      fallbackCategory ? '채용 출처 기반 임시 분류' : '회사명 또는 분류 근거 부족',
      fallbackCategory ? 'source-fallback' : 'unknown'
    );
  }

  const idList = Array.from(ids);
  const primary = PRIMARY_PRIORITY.find(category => idList.includes(category)) || idList[0] || 'unknown';
  const labels = idList.map(id => COMPANY_CATEGORY_META[id]?.label || id);
  const confidence = Math.max(...idList.map(id => confidenceByCategory.get(id) || 0), 0);
  const status = getClassificationStatus(primary, idList, confidence, companyCandidate);
  const reason = getClassificationReason(primary, evidence, status);

  return {
    primary,
    primaryCategory: primary,
    ids: idList,
    categories: idList,
    labels,
    confidence,
    status,
    reason,
    evidence,
  };
}

function getClassificationStatus(primary, ids, confidence, companyCandidate) {
  if (!companyCandidate || isLikelyNonCompanyName(companyCandidate) || primary === 'unknown' || primary === 'other') {
    return 'unknown';
  }
  if (confidence < 50) return 'review_needed';
  if (hasClassificationConflict(ids, confidence)) return 'conflict';
  return 'auto';
}

function hasClassificationConflict(ids, confidence) {
  if (confidence >= CATEGORY_CONFIDENCE.source) return false;
  const categorySet = new Set(ids);
  const conflictPairs = [
    ['public', 'foreign'],
    ['public', 'startup'],
    ['public', 'large'],
    ['public', 'finance'],
    ['foreign', 'startup'],
    ['large', 'startup'],
  ];
  return conflictPairs.some(([left, right]) => categorySet.has(left) && categorySet.has(right));
}

function getClassificationReason(primary, evidence, status) {
  if (status === 'unknown') return '회사명 또는 기업유형 근거가 부족해 검토가 필요해.';
  if (status === 'review_needed') return '낮은 신뢰도의 임시 분류라 검토가 필요해.';
  if (status === 'conflict') return '서로 다른 기업유형 신호가 함께 잡혀 검토가 필요해.';
  const primaryEvidence = evidence.find(item => item.category === primary);
  return primaryEvidence?.reason || '분류 규칙에 따라 자동 분류했어.';
}

export function getDisplayCompanyName(job) {
  const company = cleanCompanyCandidate(job?.company);
  if (company && !isLikelyNonCompanyName(company)) return company;
  return inferCompanyName(job) || '회사명 확인 필요';
}

export function getPrimaryCompanyCategory(job) {
  return classifyCompany(job).primary;
}

export function getCompanyBadges(job) {
  const category = classifyCompany(job);
  const ordered = [
    category.primary,
    ...category.ids.filter(id => id !== category.primary),
  ];

  return ordered.slice(0, 2).map(id => ({
    id,
    label: COMPANY_CATEGORY_META[id]?.shortLabel || id,
    color: COMPANY_CATEGORY_META[id]?.color || COMPANY_CATEGORY_META.unknown.color,
  }));
}

export function normalizeCompanyText(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/\(주\)|㈜|주식회사|유한회사|유한책임회사|재단법인|사단법인|\(유\)|주\)/gi, '')
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

export function inferCompanyName(job) {
  const title = String(job?.title || '').replace(/\s+/g, ' ').trim();
  if (!title) return '';

  const candidates = [
    extractBracketCompany(title),
    extractSeparatedCompany(title),
    extractLegalCompany(title),
    extractCompanyBeforeDate(title),
    extractCampaignCompany(title),
    extractQuotedCompany(title),
    extractForeignCompanyPhrase(title),
    extractLeadingCompanyFromRoleTitle(title),
    extractKnownCompanyKeyword(title),
  ];

  return candidates.map(cleanCompanyCandidate).find(candidate => (
    candidate && !isLikelyNonCompanyName(candidate)
  )) || '';
}

function getCompanyCandidate(job) {
  const company = cleanCompanyCandidate(job?.company);
  if (company && !isLikelyNonCompanyName(company)) return company;
  return inferCompanyName(job);
}

function extractBracketCompany(title) {
  const match = title.match(/[\[【]([^\]】]+)[\]】]/);
  if (!match) return '';
  const value = match[1].replace(/\s*채용$/i, '').trim();
  return value;
}

function extractSeparatedCompany(title) {
  const separators = [' · ', ' - ', ' | ', ' : '];
  for (const separator of separators) {
    if (!title.includes(separator)) continue;
    const parts = title.split(separator).map(part => part.trim()).filter(Boolean);
    const [left] = parts;
    if (isReasonableCompanyCandidate(left)) return left;
    const right = parts.slice(1).find(part => isReasonableCompanyCandidate(part));
    if (right) return right;
  }
  return '';
}

function extractLegalCompany(title) {
  const patterns = [
    /^((?:\(주\)|㈜)\s*[가-힣A-Za-z0-9&.,·\s]{2,30}?)(?:본사|\s|$)/,
    /^([가-힣A-Za-z0-9&.,·\s]{2,30}?(?:\(주\)|㈜|주식회사|유한회사))(?:본사|\s|$)/,
  ];

  for (const pattern of patterns) {
    const match = title.match(pattern);
    if (match && isReasonableCompanyCandidate(match[1])) return match[1];
  }
  return '';
}

function extractCompanyBeforeDate(title) {
  const match = title.match(/^([가-힣A-Za-z0-9&.,·㈜()\s]{2,28}?)(?=\s+20\d{2}(?:년)?(?:\s|$))/);
  if (!match) return '';
  return isReasonableCompanyCandidate(match[1]) ? match[1] : '';
}

function extractCampaignCompany(title) {
  const withoutDate = title.replace(/^20\d{2}(?:년)?(?:\s*\d{1,2}월)?\s*/, '').trim();
  const match = withoutDate.match(/^([가-힣A-Za-z0-9&.,·㈜()\s]{2,28}?)(?=\s*(?:신입|경력|인턴|채용|모집|상시|수시|공채|공개채용|체험형|계약직|일반전형|I['’]?M전형|채용연계|채용전환|전환형|대졸|하계|동계|상반기|하반기)(?:\s|$|[·/_-]))/);
  if (!match) return '';
  return isReasonableCompanyCandidate(match[1]) ? match[1] : '';
}

function extractQuotedCompany(title) {
  const matches = title.matchAll(/['"“”‘’]([^'"“”‘’]{2,40})['"“”‘’]/g);
  for (const match of matches) {
    if (isReasonableCompanyCandidate(match[1])) return match[1];
  }
  return '';
}

function extractForeignCompanyPhrase(title) {
  const markerMatch = title.match(/(?:협력사|기업|회사|법인|지점)\s+([가-힣A-Za-z0-9&.,\s]{2,28}?(?:아메리카|USA|America|JAPAN|Japan|Corporation|Corp\.?|Inc\.?|LLC|Ltd\.?))/i);
  if (markerMatch && isReasonableCompanyCandidate(markerMatch[1])) return markerMatch[1];

  const legalMatch = title.match(/\b([A-Z][A-Za-z0-9&.,\s]{2,35}?(?:Corporation|Corp\.?|Inc\.?|LLC|Ltd\.?|JAPAN|Japan|America|USA))\b/i);
  if (legalMatch && isReasonableCompanyCandidate(legalMatch[1])) return legalMatch[1];

  return '';
}

function extractLeadingCompanyFromRoleTitle(title) {
  const englishBeforeKorean = title.match(/^([A-Z][A-Za-z0-9&.,\s]{1,35}?)(?=[가-힣])/);
  if (englishBeforeKorean && isReasonableCompanyCandidate(englishBeforeKorean[1])) {
    return englishBeforeKorean[1];
  }

  const beforeRoleDescriptor = title.match(/^([가-힣A-Za-z0-9&.,·㈜()\s]{2,28}?)(?=\s+(?:온라인|오프라인|글로벌|해외|국내|일본|미국|물류|구매팀|영업팀|회계팀|브랜드|VMD|재무|회계|사무행정|사업개발|마케팅|인턴|채용|모집|RA|HR|PR|MD|콘텐츠|퍼포먼스)(?:\s|$))/i);
  if (beforeRoleDescriptor && isReasonableCompanyCandidate(beforeRoleDescriptor[1])) {
    return beforeRoleDescriptor[1];
  }

  return '';
}

function extractKnownCompanyKeyword(title) {
  const normalizedTitle = normalizeCompanyText(title);
  const keywords = Object.values(CATEGORY_RULES)
    .flat()
    .filter(keyword => {
      const normalized = normalizeCompanyText(keyword);
      return normalized.length >= 3 && !/^(ai|sk|lg|cj|kt|gs|kb|hy|bat|asm|ey|pwc)$/.test(normalized);
    })
    .sort((a, b) => normalizeCompanyText(b).length - normalizeCompanyText(a).length);

  return keywords.find(keyword => normalizedTitle.includes(normalizeCompanyText(keyword))) || '';
}

function isReasonableCompanyCandidate(value) {
  const cleaned = cleanCompanyCandidate(value);
  if (!cleaned || cleaned.length < 2 || cleaned.length > 32) return false;
  const normalized = normalizeCompanyText(cleaned);
  if (isLikelyNonCompanyName(cleaned)) return false;
  if (COMPANY_STOPWORDS.some(word => normalized === normalizeCompanyText(word))) return false;
  return !/(직무|담당|지원|마케팅|영업|기획|운영|개발자|엔지니어|인턴|assistant|intern)$/i.test(cleaned);
}

function cleanCompanyCandidate(value) {
  return String(value || '')
    .replace(/^주\)/, '')
    .replace(/^\(주\)\s*/g, '')
    .replace(/^㈜\s*/g, '')
    .replace(/\s*\(주\)$/g, '')
    .replace(/^\[|\]$/g, '')
    .replace(/^\(|\)$/g, '')
    .replace(/^【|】$/g, '')
    .replace(/\s*본사$/g, '')
    .replace(/\s*(채용|모집|공고)$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isLikelyNonCompanyName(value) {
  const normalized = normalizeCompanyText(value);
  if (!normalized) return true;
  if (NON_COMPANY_NAMES.includes(normalized)) return true;
  if (/^미국인턴/.test(normalized)) return true;
  if (/^(인턴|마케팅|영업|기획|운영|경영지원|신사업|assistant|체험형|전환형인턴|채용연계형|채용전환형)$/.test(normalized)) return true;
  return false;
}

function getFallbackCompanyCategory(job, companyCandidate) {
  if (!companyCandidate || isLikelyNonCompanyName(companyCandidate)) return '';

  const rawText = [
    companyCandidate,
    job?.title,
    job?.location,
    job?.description,
  ].join(' ');

  if (
    /미국|일본|중국|홍콩|싱가포르|베트남|해외|글로벌|외국계|코리아/i.test(rawText) ||
    /(?:inc\.?|llc|ltd\.?|corp\.?|corporation|gmbh|pte\.?|america|japan|global|korea)/i.test(rawText)
  ) {
    return 'foreign';
  }

  for (const source of getJobSources(job)) {
    const fallback = SOURCE_FALLBACK_CATEGORY_RULES[source];
    if (fallback) return fallback;
  }

  return 'mid';
}

function matchesCompanyKeyword(text, keyword) {
  const normalized = normalizeCompanyText(keyword);
  if (!normalized) return false;
  if (/^[a-z0-9]{1,2}$/.test(normalized)) {
    return text === normalized || text.startsWith(normalized);
  }
  return text.includes(normalized);
}

function getJobSources(job) {
  const sources = [
    job?.source,
    ...(Array.isArray(job?.mergedSources) ? job.mergedSources : []),
    ...(Array.isArray(job?.alternateUrls)
      ? job.alternateUrls.map(item => (typeof item === 'string' ? '' : item?.source))
      : []),
  ];

  return sources
    .map(source => String(source || '').replace(/^naver_/, '').toLowerCase())
    .filter(Boolean);
}
