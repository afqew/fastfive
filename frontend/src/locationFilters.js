export const LOCATION_OPTIONS = [
  { value: 'all', label: '지역 전체' },
  { value: 'seoulAll', label: '서울 전체' },
  { value: 'gangnam', label: '강남/서초/송파' },
  { value: 'centralSeoul', label: '종로/중구/광화문' },
  { value: 'mapoYeouido', label: '마포/여의도/용산' },
  { value: 'seongsu', label: '성수/건대/왕십리' },
  { value: 'guroGasan', label: '구로/가산/영등포' },
  { value: 'gyeonggiAll', label: '경기 전체' },
  { value: 'pangyoBundang', label: '판교/분당/성남' },
  { value: 'suwonYongin', label: '수원/용인/화성' },
  { value: 'ilsanPaju', label: '고양/일산/파주' },
  { value: 'incheonSongdo', label: '인천/송도' },
  { value: 'daejeonSejong', label: '대전/세종' },
  { value: 'busanUlsan', label: '부산/울산/경남' },
  { value: 'daeguGyeongbuk', label: '대구/경북' },
  { value: 'gwangjuJeolla', label: '광주/전라' },
  { value: 'gangwonJeju', label: '강원/제주' },
  { value: 'overseas', label: '해외' },
];

export const WORK_SETTING_OPTIONS = [
  { value: 'all', label: '근무방식 전체' },
  { value: 'onsite', label: '출근' },
  { value: 'hybrid', label: '하이브리드' },
  { value: 'remote', label: '원격/재택' },
];

export const FILTER_PRESETS = [
  {
    id: 'metro',
    label: '수도권 통근',
    values: {
      location: ['seoulAll', 'gyeonggiAll', 'incheonSongdo'],
      workSetting: ['onsite', 'hybrid'],
    },
  },
  {
    id: 'seoulCore',
    label: '서울 중심',
    values: {
      location: ['gangnam', 'centralSeoul', 'mapoYeouido', 'seongsu', 'guroGasan'],
    },
  },
  {
    id: 'pangyo',
    label: '판교/분당',
    values: {
      location: ['pangyoBundang'],
    },
  },
  {
    id: 'remote',
    label: '원격 가능',
    values: {
      workSetting: ['remote', 'hybrid'],
    },
  },
  {
    id: 'global',
    label: '해외/글로벌',
    values: {
      location: ['overseas'],
      companyCategory: ['foreign'],
    },
  },
  {
    id: 'summerIntern',
    label: '여름방학 인턴',
    values: {
      employmentType: ['인턴'],
      internPeriod: ['summer', 'short', 'three'],
    },
  },
];

const LOCATION_KEYWORDS = {
  seoulAll: ['서울'],
  gangnam: ['강남', '서초', '송파', '잠실', '역삼', '선릉', '삼성동'],
  centralSeoul: ['종로', '중구', '광화문', '을지로', '명동', '시청'],
  mapoYeouido: ['마포', '여의도', '영등포', '용산', '홍대', '합정', '상암', '공덕'],
  seongsu: ['성수', '건대', '광진', '왕십리', '성동'],
  guroGasan: ['구로', '가산', '금천', '영등포', '디지털단지'],
  gyeonggiAll: [
    '경기', '성남', '분당', '판교', '수원', '용인', '화성', '고양', '일산', '파주',
    '부천', '안양', '과천', '하남', '광명', '의왕', '군포', '안산', '시흥', '김포',
    '남양주', '의정부', '평택',
  ],
  pangyoBundang: ['판교', '분당', '성남'],
  suwonYongin: ['수원', '용인', '화성', '동탄'],
  ilsanPaju: ['고양', '일산', '파주'],
  incheonSongdo: ['인천', '송도'],
  daejeonSejong: ['대전', '세종'],
  busanUlsan: ['부산', '울산', '경남', '창원', '김해', '양산'],
  daeguGyeongbuk: ['대구', '경북', '구미', '포항', '경산'],
  gwangjuJeolla: ['광주', '전라', '전북', '전남', '전주', '나주', '여수'],
  gangwonJeju: ['강원', '제주'],
  overseas: [
    '해외', '미국', '일본', '중국', '홍콩', '싱가포르', '유럽', '독일', '영국',
    '프랑스', '호주', '베트남', '태국', '인도네시아', '말레이시아', 'taipei',
    'tokyo', 'japan', 'singapore', 'united states', 'usa', 'europe',
  ],
};

const DOMESTIC_REGION_IDS = Object.keys(LOCATION_KEYWORDS).filter(id => id !== 'overseas');

export function matchesLocationGroup(job, groupId) {
  if (!groupId || groupId === 'all') return true;
  const text = normalizeText(`${job?.location || ''} ${job?.title || ''} ${job?.description || ''}`);

  if (DOMESTIC_REGION_IDS.includes(groupId) && text.includes('전국')) {
    return true;
  }

  return (LOCATION_KEYWORDS[groupId] || []).some(keyword => text.includes(normalizeText(keyword)));
}

export function classifyWorkSetting(job) {
  const text = normalizeText(`${job?.location || ''} ${job?.title || ''} ${job?.description || ''}`);
  const ids = [];

  if (job?.isRemote || /원격|재택|remote|work\s*from\s*home|wfh/.test(text)) {
    ids.push('remote');
  }
  if (/하이브리드|hybrid|부분\s*재택|재택\s*가능|유연\s*근무/.test(text)) {
    ids.push('hybrid');
  }
  if (ids.length === 0) {
    ids.push('onsite');
  }

  return {
    ids,
    labels: ids.map(id => WORK_SETTING_OPTIONS.find(option => option.value === id)?.label || id),
  };
}

export function matchesWorkSetting(job, settingId) {
  if (!settingId || settingId === 'all') return true;
  return classifyWorkSetting(job).ids.includes(settingId);
}

function normalizeText(value) {
  return String(value || '').toLowerCase();
}
