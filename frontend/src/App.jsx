import { Suspense, lazy, useState, useEffect, useMemo, useRef } from 'react';
import { collection, query, orderBy, limit, getDocs, doc, getDoc, setDoc, deleteDoc, serverTimestamp, onSnapshot, increment, writeBatch } from 'firebase/firestore';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import { getDownloadURL, ref as storageRef, uploadBytesResumable } from 'firebase/storage';
import { auth, db, firebaseConfig, storage } from './firebase';
import JobCard from './components/JobCard';
import FilterSidebar from './components/FilterSidebar';
import SearchSettingsPanel from './components/SearchSettingsPanel';
import { AuthRequiredPanel, AuthScreen } from './components/AuthPanels';
import { ViewTabs } from './components/ViewTabs';
import { EmptyState, HideReasonModal, LoadingGrid, PageControls, SearchBar, SnapshotViewerModal, formatTime } from './components/UiPanels';
import { DEFAULT_SEARCH_SETTINGS } from './jobOptions';
import { classifyCompany, getDisplayCompanyName } from './companyClassifier';
import { classifyInternPeriod } from './internshipPeriod';
import { classifyWorkSetting, matchesLocationGroup, matchesWorkSetting } from './locationFilters';
import { getMonthlyCalendarEventCount } from './calendarUtils';
import { buildResumeDraftFromText, getDefaultResumeMaster, normalizeResumeMaster } from './resumeMasterUtils';

const SETTINGS_STORAGE_KEY = 'gugujik-search-settings';
const FAVORITES_STORAGE_KEY = 'gugujik-favorite-jobs';
const HIDDEN_STORAGE_KEY = 'gugujik-hidden-jobs';
const INTERESTED_COMPANIES_STORAGE_KEY = 'gugujik-interested-companies';
const FAVORITES_COLLECTION = 'user_favorites';
const HIDDEN_COLLECTION = 'user_hidden_jobs';
const INTERESTED_COMPANIES_COLLECTION = 'user_interested_companies';
const INTERESTED_COMPANIES_DOC = 'default';
const FILE_BLOBS_COLLECTION = 'file_blobs';
const SNAPSHOT_REQUESTS_COLLECTION = 'snapshot_requests';
const APPLICATION_FILES_STORAGE_PREFIX = 'application_files';
const RESUME_FILES_STORAGE_PREFIX = 'resume_files';
const RESUME_MASTER_COLLECTION = 'resume_master';
const RESUME_MASTER_DOC = 'default';
const ANALYSIS_REQUESTS_COLLECTION = 'analysis_requests';
const JOB_ANALYSES_COLLECTION = 'job_analyses';
const ACTIVITY_COLLECTION = 'activity';
const ACTIVITY_DOC = 'default';
const ADMIN_STATS_ENDPOINT = `https://us-central1-${firebaseConfig.projectId}.cloudfunctions.net/adminStats`;
const ADMIN_ROUTE = '/admin';
const ADMIN_LOGIN_USERNAME = 'dbtlgns1';
const ADMIN_LOGIN_EMAIL = `${ADMIN_LOGIN_USERNAME}@snu.ac.kr`;
const COMPANY_CLASSIFICATIONS_COLLECTION = 'company_classifications';
const JOB_PAGE_SIZE = 30;
const FILTER_SCAN_BATCH_SIZE = 400;
const MAX_FILTER_SCAN_BATCHES = 40;
const SavedJobsBoardView = lazy(() => import('./components/SavedJobsBoard'));
const CalendarBoard = lazy(() => import('./components/CalendarBoard'));
const AdminRouteView = lazy(() => import('./components/AdminDashboard'));
const ResumeMasterBoardView = lazy(() => import('./components/ResumeMasterBoard'));
const InterestedCompaniesBoardView = lazy(() => import('./components/PersonalBoards').then(module => ({ default: module.InterestedCompaniesBoard })));
const HiddenJobsBoardView = lazy(() => import('./components/PersonalBoards').then(module => ({ default: module.HiddenJobsBoard })));
const FIRESTORE_FILE_CHUNK_SIZE = 600000;
const MAX_FIRESTORE_FILE_SIZE = 25 * 1024 * 1024;
let pdfJsLoader = null;

const DEFAULT_FILTERS = {
  companyCategory: [],
  experience: [],
  location: [],
  workSetting: [],
  employmentType: [],
  internPeriod: [],
  skills: [],
  keyword: '',
};

const SORT_OPTIONS = [
  { value: 'recommended', label: '추천순' },
  { value: 'latest', label: '최신순' },
  { value: 'deadline', label: '마감임박순' },
  { value: 'business', label: '문과 직무 우선' },
  { value: 'careerLow', label: '경력 낮은순' },
  { value: 'company', label: '회사명순' },
];

const APPLICATION_STATUS_OPTIONS = [
  { value: 'watching', label: '관심' },
  { value: 'planned', label: '지원예정' },
  { value: 'applied', label: '지원완료' },
  { value: 'interview', label: '면접' },
  { value: 'rejected', label: '탈락' },
  { value: 'accepted', label: '합격' },
  { value: 'paused', label: '보류' },
];

const HIDE_REASON_OPTIONS = [
  { value: 'not_interested', label: '그냥 관심 없음' },
  { value: 'role', label: '직무가 안 맞음' },
  { value: 'company', label: '회사/업종이 안 맞음' },
  { value: 'location', label: '지역/근무형태가 안 맞음' },
  { value: 'career', label: '경력 조건이 안 맞음' },
  { value: 'overseas', label: '해외/비자 공고라 제외' },
  { value: 'unclear_company', label: '회사명이 불명확함' },
  { value: 'duplicate', label: '이미 본 공고' },
];

const DEFAULT_INTERESTED_COMPANIES = [
  '네이버',
  '카카오',
  'CJ',
  '무신사',
  '토스',
  '하이퍼커넥트',
  '에이블리',
  '대학내일',
  '제일기획',
];

const AUTH_REQUIRED_VIEW_MODES = new Set(['favorites', 'resume', 'hidden', 'companies', 'calendar', 'admin']);

const BUSINESS_ROLE_KEYWORDS = [
  '마케팅', '콘텐츠', '브랜드', '브랜딩', '기획', '전략', 'hr', '인사', '영업', '운영',
  'md', '서비스기획', '서비스 기획', 'pr', '홍보', '회계', '재무', '총무', '사무',
  '광고', '커머스', '비즈니스', '사업', '고객', 'cs', '교육', '디자인', '리서치',
];

const DEV_ROLE_KEYWORDS = [
  'developer', 'engineer', 'software', 'backend', 'frontend', 'android', 'ios',
  '개발', '서버', '프론트엔드', '백엔드', '데이터', 'ai', 'ml', 'java', 'python', 'react',
];

const HARD_DEV_ROLE_PATTERNS = [
  /backend|front[-\s]?end|full[-\s]?stack|software\s+engineer|developer|devops|firmware/i,
  /\b(?:ios|android|java|python|react|node\.?js|kotlin|swift)\b/i,
  /\b(?:ml|ai|data|security|qa)\s+engineer\b/i,
  /백엔드|프론트엔드|풀스택|서버\s*개발|웹\s*개발|앱\s*개발|소프트웨어|펌웨어/i,
  /개발자|시스템\s*엔지니어|데이터\s*엔지니어|보안\s*엔지니어/i,
];

const NON_DEV_SUPPORT_PATTERNS = [
  /어시스턴트|assistant|운영|기획|마케팅|영업|콘텐츠|브랜드|디자인|hr|인사|총무|재무|회계|md|ae|am|지원/i,
];

const NON_DEV_CONTEXT_PATTERNS = [
  /사업\s*개발|조직\s*개발|상품\s*개발|콘텐츠\s*개발|교육\s*개발|인재\s*개발/i,
  /기업문화|컨퍼런스\s*지원|행사\s*지원|파트너십|제휴/i,
];

function isAdminPath(pathname = '') {
  return String(pathname || '').replace(/\/+$/, '') === ADMIN_ROUTE;
}

const COMPANY_RECOMMENDATION_WEIGHTS = {
  large: 18,
  startup: 16,
  foreign: 14,
  finance: 10,
  mid: 8,
  small: 5,
  public: 6,
  nonprofit: 3,
  unknown: 0,
  other: 0,
};

export default function App() {
  const [routePath, setRoutePath] = useState(() => window.location.pathname);
  const isAdminRoute = isAdminPath(routePath);
  const [authUser, setAuthUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [authMode, setAuthMode] = useState('signin');
  const [authStatus, setAuthStatus] = useState('');
  const [adminAuthStatus, setAdminAuthStatus] = useState('');
  const [showAuthPanel, setShowAuthPanel] = useState(false);
  const [pages, setPages] = useState([]);
  const [currentPageIndex, setCurrentPageIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [pageLoading, setPageLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [lastUpdated, setLastUpdated] = useState(null);
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [sortBy, setSortBy] = useState('recommended');
  const [searchSettings, setSearchSettings] = useState(DEFAULT_SEARCH_SETTINGS);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsStatus, setSettingsStatus] = useState('');
  const [favoriteMap, setFavoriteMap] = useState({});
  const [hiddenMap, setHiddenMap] = useState({});
  const [interestedCompanies, setInterestedCompanies] = useState(DEFAULT_INTERESTED_COMPANIES);
  const [pendingHideJob, setPendingHideJob] = useState(null);
  const [companyInput, setCompanyInput] = useState('');
  const [viewMode, setViewMode] = useState(() => (isAdminPath(window.location.pathname) ? 'admin' : 'all'));
  const [selectedFavoriteKey, setSelectedFavoriteKey] = useState('');
  const [uploadProgressMap, setUploadProgressMap] = useState({});
  const [resumeMaster, setResumeMaster] = useState(() => getDefaultResumeMaster());
  const [resumeSaving, setResumeSaving] = useState(false);
  const [resumeStatus, setResumeStatus] = useState('');
  const [resumeUploadState, setResumeUploadState] = useState(null);
  const [analysisMap, setAnalysisMap] = useState({});
  const [analysisRequestMap, setAnalysisRequestMap] = useState({});
  const [snapshotViewer, setSnapshotViewer] = useState(null);
  const [adminStats, setAdminStats] = useState(null);
  const [adminLoading, setAdminLoading] = useState(false);
  const [adminError, setAdminError] = useState('');
  const [companyClassificationDocs, setCompanyClassificationDocs] = useState({});
  const [companyClassificationStatus, setCompanyClassificationStatus] = useState('');
  const [companyClassificationSavingKey, setCompanyClassificationSavingKey] = useState('');
  const requestSeq = useRef(0);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, user => {
      setAuthUser(user);
      if (user) {
        setShowAuthPanel(false);
        setAuthStatus('');
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    const handleRouteChange = () => setRoutePath(window.location.pathname);
    window.addEventListener('popstate', handleRouteChange);
    return () => window.removeEventListener('popstate', handleRouteChange);
  }, []);

  useEffect(() => {
    if (isAdminRoute && viewMode !== 'admin') {
      setViewMode('admin');
      return;
    }
    if (!isAdminRoute && viewMode === 'admin') {
      setViewMode('all');
    }
  }, [isAdminRoute, viewMode]);

  useEffect(() => {
    if (!authReady) return;
    loadSearchSettings(authUser?.uid);
    if (!authUser) {
      setFavoriteMap({});
      setHiddenMap({});
      setInterestedCompanies(DEFAULT_INTERESTED_COMPANIES);
      setResumeMaster(getDefaultResumeMaster());
      setAnalysisMap({});
      setAnalysisRequestMap({});
      setAdminStats(null);
      setAdminError('');
      return;
    }
    loadFavorites(authUser.uid);
    loadHiddenJobs(authUser.uid);
    loadInterestedCompanies(authUser.uid);
    loadResumeMaster(authUser.uid);
    loadJobAnalyses(authUser.uid);
    loadAnalysisRequests(authUser.uid);
    recordUserActivity(authUser.uid);
  }, [authReady, authUser?.uid]);

  useEffect(() => {
    if (!authUser) return undefined;

    const unsubscribeAnalyses = onSnapshot(
      userCollection(authUser.uid, JOB_ANALYSES_COLLECTION),
      snap => {
        setAnalysisMap(Object.fromEntries(
          snap.docs.map(item => [item.id, normalizeFirestoreValue(item.data())])
        ));
      },
      err => console.warn('Job analyses realtime load failed:', err)
    );

    const unsubscribeRequests = onSnapshot(
      userCollection(authUser.uid, ANALYSIS_REQUESTS_COLLECTION),
      snap => {
        setAnalysisRequestMap(Object.fromEntries(
          snap.docs.map(item => [item.id, normalizeFirestoreValue(item.data())])
        ));
      },
      err => console.warn('Analysis requests realtime load failed:', err)
    );

    return () => {
      unsubscribeAnalyses();
      unsubscribeRequests();
    };
  }, [authUser?.uid]);

  useEffect(() => {
    if (viewMode !== 'admin' || !authUser) return;
    loadAdminStats();
  }, [viewMode, authUser?.uid]);

  useEffect(() => {
    if (viewMode !== 'admin' || !authUser) {
      setCompanyClassificationDocs({});
      setCompanyClassificationStatus('');
      return undefined;
    }

    setCompanyClassificationStatus('기업 분류 DB를 불러오는 중...');
    const unsubscribe = onSnapshot(
      collection(db, COMPANY_CLASSIFICATIONS_COLLECTION),
      snap => {
        setCompanyClassificationDocs(Object.fromEntries(
          snap.docs.map(item => [item.id, normalizeFirestoreValue({ id: item.id, ...item.data() })])
        ));
        setCompanyClassificationStatus('');
      },
      err => {
        console.warn('Company classifications load failed:', err);
        setCompanyClassificationDocs({});
        setCompanyClassificationStatus('기업 분류 DB를 불러오지 못했어.');
      }
    );

    return unsubscribe;
  }, [viewMode, authUser?.uid]);

  const listMode = viewMode === 'today' ? 'today' : 'all';
  const recommendationContext = useMemo(
    () => buildRecommendationContext(favoriteMap, hiddenMap, interestedCompanies),
    [favoriteMap, hiddenMap, interestedCompanies]
  );
  const filterKey = useMemo(
    () => JSON.stringify({ filters, sortBy, listMode }),
    [filters, sortBy, listMode]
  );

  useEffect(() => {
    if (!authReady) return;
    const timer = window.setTimeout(() => {
      loadJobs();
    }, 200);
    return () => window.clearTimeout(timer);
  }, [filterKey, authReady, authUser?.uid]);

  const currentPage = pages[currentPageIndex] || { jobs: [], nextPageToken: '', overflow: [], hasMore: false };
  const jobs = currentPage.jobs;
  const hasPreviousPage = currentPageIndex > 0;
  const hasNextPage = Boolean(pages[currentPageIndex + 1] || currentPage.hasMore);

  async function loadJobs() {
    const requestId = ++requestSeq.current;
    setLoading(true);
    setPageLoading(false);
    setLoadError('');
    try {
      const page = await loadMatchingJobsPage({
        filters,
        sortBy,
        hiddenMap,
        todayOnly: listMode === 'today',
        recommendationContext,
      });
      if (requestId !== requestSeq.current) return;
      applyLoadedPage(page, 0, true);
    } catch (primaryErr) {
      console.warn('REST 공고 로딩 실패, SDK 예비 경로 사용:', primaryErr);
      try {
        const page = await loadJobsViaSdkPage({
          filters,
          sortBy,
          hiddenMap,
          todayOnly: listMode === 'today',
          recommendationContext,
        });
        if (requestId !== requestSeq.current) return;
        applyLoadedPage(page, 0, true);
      } catch (fallbackErr) {
        if (requestId !== requestSeq.current) return;
        console.error('공고 로딩 실패:', fallbackErr);
        setPages([]);
        setLoadError('공고를 불러오지 못했어요. 새로고침을 한 번 눌러주세요.');
      }
    } finally {
      setLoading(false);
    }
  }

  function applyLoadedPage(page, index, replace = false) {
    setPages(prev => {
      const next = replace ? [] : [...prev];
      next[index] = page;
      return next;
    });
    setCurrentPageIndex(index);
    if (page.jobs.length > 0) {
      setLastUpdated(new Date(page.jobs[0].crawledAt));
    }
  }

  async function goToNextPage() {
    const nextIndex = currentPageIndex + 1;
    const cached = pages[nextIndex];

    if (cached) {
      applyLoadedPage(cached, nextIndex);
      scrollToResults();
      return;
    }
    if (!currentPage.hasMore || pageLoading) return;

    setPageLoading(true);
    setLoadError('');
    try {
      const page = await loadMatchingJobsPage({
        filters,
        sortBy,
        hiddenMap,
        todayOnly: listMode === 'today',
        recommendationContext,
        startToken: currentPage.nextPageToken,
        carry: currentPage.overflow || [],
      });
      applyLoadedPage(page, nextIndex);
      scrollToResults();
    } catch (err) {
      console.error('다음 페이지 로딩 실패:', err);
      setLoadError('다음 페이지를 불러오지 못했어요. 잠시 뒤 다시 눌러주세요.');
    } finally {
      setPageLoading(false);
    }
  }

  function goToPreviousPage() {
    if (currentPageIndex === 0 || pageLoading) return;
    setCurrentPageIndex(index => Math.max(0, index - 1));
    scrollToResults();
  }

  function updateFilters(nextFilters) {
    setLoading(true);
    setLoadError('');
    setFilters(prev => (
      typeof nextFilters === 'function' ? nextFilters(prev) : nextFilters
    ));
  }

  async function handleAuthSubmit({ email, password, mode }) {
    setAuthStatus('');
    try {
      if (mode === 'signup') {
        await createUserWithEmailAndPassword(auth, email, password);
      } else {
        await signInWithEmailAndPassword(auth, email, password);
      }
    } catch (err) {
      console.error('Auth failed:', err);
      setAuthStatus(getAuthErrorMessage(err));
    }
  }

  async function handleAdminAuthSubmit({ username, password }) {
    setAdminAuthStatus('');
    const normalizedUsername = String(username || '').trim().toLowerCase();
    if (normalizedUsername !== ADMIN_LOGIN_USERNAME) {
      setAdminAuthStatus('관리자 계정만 로그인할 수 있어요.');
      return;
    }
    try {
      await signInWithEmailAndPassword(auth, ADMIN_LOGIN_EMAIL, password);
    } catch (err) {
      console.error('Admin auth failed:', err);
      setAdminAuthStatus(getAuthErrorMessage(err));
    }
  }

  async function handlePasswordReset(email) {
    setAuthStatus('');
    if (!email) {
      setAuthStatus('비밀번호 재설정 메일을 받을 이메일을 먼저 입력해줘.');
      return;
    }
    try {
      await sendPasswordResetEmail(auth, email);
      setAuthStatus('비밀번호 재설정 메일을 보냈어.');
    } catch (err) {
      console.error('Password reset failed:', err);
      setAuthStatus(getAuthErrorMessage(err));
    }
  }

  async function handleSignOut() {
    await signOut(auth);
    setFavoriteMap({});
    setHiddenMap({});
    setInterestedCompanies(DEFAULT_INTERESTED_COMPANIES);
    setResumeMaster(getDefaultResumeMaster());
    setAnalysisMap({});
    setAnalysisRequestMap({});
    setAdminStats(null);
    setAdminError('');
    setAdminAuthStatus('');
    setPages([]);
  }

  async function loadAdminStats() {
    if (!authUser) return;
    setAdminLoading(true);
    setAdminError('');
    try {
      const token = await authUser.getIdToken();
      const res = await fetch(ADMIN_STATS_ENDPOINT, {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setAdminStats(data);
    } catch (err) {
      console.error('Admin stats load failed:', err);
      setAdminStats(null);
      setAdminError(err.message === 'Forbidden' ? '관리자 권한이 없어요.' : '관리자 통계를 불러오지 못했어요.');
    } finally {
      setAdminLoading(false);
    }
  }

  async function saveCompanyClassification(company, draft) {
    if (!authUser || !company?.key) return;
    const key = company.key;
    setCompanyClassificationSavingKey(key);
    setCompanyClassificationStatus('');
    try {
      const payload = buildManualCompanyClassificationPayload(company, draft);
      await setDoc(doc(db, COMPANY_CLASSIFICATIONS_COLLECTION, key), payload, { merge: true });
      setCompanyClassificationStatus(`${company.company} 분류를 저장했어.`);
    } catch (err) {
      console.error('Company classification save failed:', err);
      setCompanyClassificationStatus('기업 분류 저장에 실패했어. 관리자 권한이나 Firestore 규칙을 확인해야 해.');
    } finally {
      setCompanyClassificationSavingKey('');
    }
  }

  async function backfillCompanyClassifications() {
    if (!authUser) return;
    const rows = (companyClassification.groups || [])
      .flatMap(group => group.companies || [])
      .filter(company => company?.key && !company.locked);

    if (rows.length === 0) {
      setCompanyClassificationStatus('저장할 기업 분류가 없어.');
      return;
    }

    setCompanyClassificationSavingKey('__backfill__');
    setCompanyClassificationStatus(`기업 분류 ${rows.length}개를 DB에 저장하는 중...`);
    try {
      const chunkSize = 400;
      let savedCount = 0;
      for (let index = 0; index < rows.length; index += chunkSize) {
        const batch = writeBatch(db);
        for (const company of rows.slice(index, index + chunkSize)) {
          batch.set(
            doc(db, COMPANY_CLASSIFICATIONS_COLLECTION, company.key),
            buildAutoCompanyClassificationPayload(company),
            { merge: true }
          );
        }
        await batch.commit();
        savedCount += Math.min(chunkSize, rows.length - index);
        setCompanyClassificationStatus(`기업 분류 ${savedCount}/${rows.length}개 저장 중...`);
      }
      setCompanyClassificationStatus(`기업 분류 ${rows.length}개를 DB에 저장했어.`);
    } catch (err) {
      console.error('Company classification backfill failed:', err);
      setCompanyClassificationStatus('기업 분류 DB 저장에 실패했어. 관리자 권한이나 Firestore 규칙을 확인해야 해.');
    } finally {
      setCompanyClassificationSavingKey('');
    }
  }

  async function recordUserActivity(uid) {
    if (!uid) return;
    try {
      const activityRef = userDoc(uid, ACTIVITY_COLLECTION, ACTIVITY_DOC);
      const activitySnap = await getDoc(activityRef);
      await setDoc(activityRef, {
        uid,
        ...(activitySnap.exists() ? {} : { firstSeenAt: serverTimestamp() }),
        lastSeenAt: serverTimestamp(),
        visitCount: increment(1),
        userAgent: window.navigator.userAgent.slice(0, 240),
      }, { merge: true });
    } catch (err) {
      console.warn('User activity tracking failed:', err);
    }
  }

  async function loadFavorites(uid) {
    if (!uid) return;
    const localFavorites = loadFavoriteMap();
    setFavoriteMap(localFavorites);

    try {
      const firebaseFavorites = await loadFavoriteMapFromFirebase(uid);
      const mergedFavorites = mergeFavoriteMaps(localFavorites, firebaseFavorites);
      setFavoriteMap(prev => {
        const latest = mergeFavoriteMaps(mergedFavorites, prev);
        saveFavoriteMap(latest);
        return latest;
      });
      await syncLocalFavoritesToFirebase(uid, localFavorites, firebaseFavorites);
    } catch (err) {
      console.warn('Saved jobs Firebase load failed:', err);
    }
  }

  async function loadHiddenJobs(uid) {
    if (!uid) return;
    const localHidden = loadHiddenMap();
    setHiddenMap(localHidden);

    try {
      const firebaseHidden = await loadHiddenMapFromFirebase(uid);
      const mergedHidden = mergeHiddenMaps(localHidden, firebaseHidden);
      setHiddenMap(prev => {
        const latest = mergeHiddenMaps(mergedHidden, prev);
        saveHiddenMap(latest);
        return latest;
      });
      await syncLocalHiddenToFirebase(uid, localHidden, firebaseHidden);
    } catch (err) {
      console.warn('Hidden jobs Firebase load failed:', err);
    }
  }

  async function loadInterestedCompanies(uid) {
    if (!uid) return;
    const localCompanies = loadInterestedCompaniesFromLocal();
    if (localCompanies.length > 0) setInterestedCompanies(localCompanies);

    try {
      const snap = await getDoc(userDoc(uid, INTERESTED_COMPANIES_COLLECTION, INTERESTED_COMPANIES_DOC));
      if (snap.exists()) {
        const data = normalizeFirestoreValue(snap.data());
        const companies = normalizeInterestedCompanies(data.companies);
        if (companies.length > 0) {
          setInterestedCompanies(companies);
          saveInterestedCompaniesToLocal(companies);
        }
      } else if (localCompanies.length > 0) {
        await saveInterestedCompaniesToFirebase(uid, localCompanies);
      } else {
        await saveInterestedCompaniesToFirebase(uid, DEFAULT_INTERESTED_COMPANIES);
      }
    } catch (err) {
      console.warn('Interested companies Firebase load failed:', err);
    }
  }

  async function loadSearchSettings(uid) {
    try {
      const stored = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (stored) {
        setSearchSettings({ ...DEFAULT_SEARCH_SETTINGS, ...JSON.parse(stored) });
      }

      if (uid) {
        const snap = await getDoc(doc(db, 'settings', 'default'));
        if (snap.exists()) {
          const data = snap.data();
          const next = { ...DEFAULT_SEARCH_SETTINGS, ...data };
          setSearchSettings(next);
          localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(stripRuntimeFields(next)));
        }
      }
    } catch (err) {
      console.error('수집 조건 로딩 실패:', err);
      setSettingsStatus('수집 조건 로딩 실패');
    }
  }

  async function saveSearchSettings(nextSettings) {
    const next = { ...DEFAULT_SEARCH_SETTINGS, ...nextSettings };
    setSearchSettings(next);
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(stripRuntimeFields(next)));
    setSettingsSaving(true);
    setSettingsStatus('');

    try {
      if (authUser) {
        await setDoc(doc(db, 'settings', 'default'), {
          ...stripRuntimeFields(next),
          updatedAt: serverTimestamp(),
        }, { merge: true });
        setSettingsStatus('저장됨');
      } else {
        setSettingsStatus('로컬 저장됨');
      }
    } catch (err) {
      console.error('수집 조건 저장 실패:', err);
      setSettingsStatus('로컬 저장됨');
    } finally {
      setSettingsSaving(false);
    }
  }

  // 필터 + 정렬 적용
  const filtered = useMemo(() => {
    return prepareJobsForDisplay(
      jobs.filter(job => matchesFilters(job, filters) && !isHiddenJob(job, hiddenMap)),
      sortBy,
      filters.keyword,
      recommendationContext
    );
  }, [jobs, filters, sortBy, hiddenMap, recommendationContext]);
  const liveJobLookup = useMemo(
    () => buildLiveJobLookup(jobs),
    [jobs]
  );
  const savedFavoriteJobs = useMemo(
    () => Object.values(favoriteMap).map(job => mergeFavoriteWithLiveJob(job, liveJobLookup)),
    [favoriteMap, liveJobLookup]
  );
  const favoriteDisplayJobs = useMemo(() => {
    return prepareFavoriteJobsForDisplay(
      savedFavoriteJobs,
      sortBy,
      '',
      recommendationContext
    );
  }, [savedFavoriteJobs, sortBy, recommendationContext]);
  const showingFavorites = viewMode === 'favorites';
  const showingHidden = viewMode === 'hidden';
  const showingCalendar = viewMode === 'calendar';
  const showingCompanies = viewMode === 'companies';
  const showingResume = viewMode === 'resume';
  const showingAdmin = viewMode === 'admin';
  const authRequiredView = !authUser && AUTH_REQUIRED_VIEW_MODES.has(viewMode);
  const listView = viewMode === 'all' || viewMode === 'today';
  const hiddenJobs = useMemo(
    () => prepareJobsForDisplay(Object.values(hiddenMap), sortBy, '', recommendationContext),
    [hiddenMap, sortBy, recommendationContext]
  );
  const companyClassification = useMemo(
    () => buildCompanyClassificationInventory(jobs, companyClassificationDocs),
    [jobs, companyClassificationDocs]
  );
  const displayJobs = showingFavorites ? favoriteDisplayJobs : filtered;
  const headlineCount = showingHidden
    ? hiddenJobs.length
    : showingCompanies
      ? interestedCompanies.length
      : showingCalendar
        ? getMonthlyCalendarEventCount(favoriteDisplayJobs)
        : showingResume
          ? resumeMaster.experiences.length
          : showingAdmin
            ? (adminStats?.stats?.authUserCount || 0)
            : displayJobs.length;
  const favoriteStatusGroups = useMemo(
    () => groupFavoriteJobsByStatus(favoriteDisplayJobs),
    [favoriteDisplayJobs]
  );
  const selectedFavoriteJob = useMemo(() => {
    if (!selectedFavoriteKey) return null;
    return favoriteDisplayJobs.find(job => getFavoriteKey(job) === selectedFavoriteKey) || null;
  }, [favoriteDisplayJobs, selectedFavoriteKey]);

  function requireAuth(message = '저장, 숨김, 지원 관리는 로그인 후 사용할 수 있어.') {
    setAuthMode('signin');
    setAuthStatus(message);
    setShowAuthPanel(true);
    scrollToResults();
  }

  function toggleFavorite(job) {
    if (!authUser) {
      requireAuth('공고를 저장하려면 로그인해줘. 저장한 공고와 메모는 계정에 보관할게.');
      return;
    }
    const key = getFavoriteKey(job);
    if (!key) return;

    setFavoriteMap(prev => {
      const next = { ...prev };
      if (next[key]) {
        delete next[key];
        deleteFavoriteFromFirebase(authUser.uid, key).catch(err => logFavoritePersistenceError('delete', err));
      } else {
        const savedJob = withFavoriteDefaults(serializeFavoriteJob(job, key));
        if (savedJob.url) {
          savedJob.pageSnapshot = buildQueuedPageSnapshot(key, 'auto_save');
          savePageSnapshotRequest(savedJob, key, savedJob.pageSnapshot)
            .catch(err => console.warn('Page snapshot queue failed:', err));
        }
        next[key] = savedJob;
        saveFavoriteJobToFirebase(authUser.uid, savedJob).catch(err => logFavoritePersistenceError('save', err));
      }
      saveFavoriteMap(next);
      return next;
    });
  }

  function addManualFavoriteJob(values) {
    if (!authUser) {
      requireAuth('수기 공고를 저장하려면 로그인해줘. 저장한 공고와 메모는 계정에 보관할게.');
      return;
    }

    const title = String(values?.title || '').trim();
    if (!title) return;

    const now = new Date().toISOString();
    const key = `manual:${Date.now().toString(36)}:${Math.random().toString(36).slice(2, 8)}`;
    const savedJob = withFavoriteDefaults({
      favoriteKey: key,
      id: key,
      title,
      company: String(values?.company || '').trim() || '회사명 미정',
      location: String(values?.location || '').trim(),
      employmentType: String(values?.employmentType || '').trim(),
      experience: String(values?.experience || '').trim(),
      deadline: String(values?.deadline || '').trim(),
      source: 'manual',
      sourceName: '수기 입력',
      isManual: true,
      applicationStatus: values?.applicationStatus || 'planned',
      savedAt: now,
      updatedAt: now,
      crawledAt: now,
    });

    setFavoriteMap(prev => {
      const next = { ...prev, [key]: savedJob };
      saveFavoriteMap(next);
      saveFavoriteJobToFirebase(authUser.uid, savedJob).catch(err => logFavoritePersistenceError('save', err));
      return next;
    });
    setSelectedFavoriteKey(key);
    setViewMode('favorites');
    scrollToResults();
  }

  function updateFavoriteMeta(job, patch) {
    if (!authUser) return;
    const key = getFavoriteKey(job);
    if (!key) return;

    setFavoriteMap(prev => {
      if (!prev[key]) return prev;
      const now = new Date().toISOString();
      const nextJob = withFavoriteDefaults({
        ...prev[key],
        ...patch,
        statusUpdatedAt: now,
        updatedAt: now,
      });
      const today = getTodayInputValue();
      if (patch.applicationStatus === 'applied' && !nextJob.appliedDate) nextJob.appliedDate = today;
      if (patch.applicationStatus === 'rejected' && !nextJob.rejectedDate) nextJob.rejectedDate = today;
      if (
        Object.prototype.hasOwnProperty.call(patch, 'resultDate')
        && patch.resultDate !== prev[key].resultDate
      ) {
        nextJob.resultReminderSentFor = '';
        nextJob.resultReminderSentAt = '';
      }
      const next = { ...prev, [key]: nextJob };
      saveFavoriteMap(next);
      saveFavoriteJobToFirebase(authUser.uid, nextJob).catch(err => logFavoritePersistenceError('save', err));
      return next;
    });
  }

  function isFavoriteJob(job) {
    return Boolean(favoriteMap[getFavoriteKey(job)]);
  }

  function requestHideJob(job) {
    if (!authUser) {
      requireAuth('공고를 숨기려면 로그인해줘. 그래야 같은 공고가 다시 보여도 계속 숨겨둘 수 있어.');
      return;
    }
    setPendingHideJob(job);
  }

  function confirmHideJob(reason = 'not_interested') {
    if (!pendingHideJob) return;
    hideJob(pendingHideJob, reason);
    setPendingHideJob(null);
  }

  function hideJob(job, reason = 'not_interested') {
    if (!authUser) return;
    const key = getHiddenKey(job);
    if (!key) return;

    const hiddenJob = serializeHiddenJob(job, key, reason);
    const hiddenKeys = new Set(getHiddenLookupKeys(hiddenJob));
    setHiddenMap(prev => {
      const next = mergeHiddenMaps(prev, Object.fromEntries(expandHiddenEntry(key, hiddenJob)));
      saveHiddenMap(next);
      return next;
    });
    saveHiddenJobToFirebase(authUser.uid, hiddenJob).catch(err => logHiddenPersistenceError('save', err));

    setPages(prev => prev.map(page => ({
      ...page,
      jobs: (page.jobs || []).filter(item => !getHiddenLookupKeys(item).some(itemKey => hiddenKeys.has(itemKey))),
      overflow: (page.overflow || []).filter(item => !getHiddenLookupKeys(item).some(itemKey => hiddenKeys.has(itemKey))),
    })));
  }

  function restoreHiddenJob(job) {
    if (!authUser) return;
    const keys = getHiddenLookupKeys(job);
    if (keys.length === 0) return;

    setHiddenMap(prev => {
      const next = { ...prev };
      keys.forEach(key => {
        delete next[key];
      });
      saveHiddenMap(next);
      return next;
    });
    Promise.allSettled(keys.map(key => deleteHiddenFromFirebase(authUser.uid, key)))
      .then(results => {
        results.forEach(result => {
          if (result.status === 'rejected') {
            logHiddenPersistenceError('delete', result.reason);
          }
        });
      });
  }

  function openSavedJob(job) {
    const key = getFavoriteKey(job);
    if (!key) return;
    setSelectedFavoriteKey(key);
    setViewMode('favorites');
    scrollToResults();
  }

  function closeSavedJobDetail() {
    setSelectedFavoriteKey('');
    scrollToResults();
  }

  function addInterestedCompany(event) {
    event.preventDefault();
    const nextCompany = companyInput.trim();
    if (!nextCompany) return;
    updateInterestedCompanies(prev => [...prev, nextCompany]);
    setCompanyInput('');
  }

  function removeInterestedCompany(company) {
    updateInterestedCompanies(prev => prev.filter(item => item !== company));
  }

  function updateInterestedCompanies(updater) {
    setInterestedCompanies(prev => {
      const next = normalizeInterestedCompanies(
        typeof updater === 'function' ? updater(prev) : updater
      );
      saveInterestedCompaniesToLocal(next);
      if (authUser) {
        saveInterestedCompaniesToFirebase(authUser.uid, next).catch(err => console.warn('Interested companies Firebase save failed:', err));
      }
      return next;
    });
  }

  function setUploadProgress(key, next) {
    if (!key) return;
    setUploadProgressMap(prev => ({
      ...prev,
      [key]: next,
    }));
  }

  function clearUploadProgress(key) {
    if (!key) return;
    setUploadProgressMap(prev => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  async function uploadApplicationFile(job, file) {
    if (!authUser) return;
    const key = getFavoriteKey(job);
    if (!key || !file) return;

    const progressKey = key;
    try {
      if (file.size > MAX_FIRESTORE_FILE_SIZE) {
        throw new Error('파일이 너무 커요. 지금은 25MB 이하 파일만 첨부할 수 있어요.');
      }

      const safeName = file.name.replace(/[^\p{L}\p{N}._-]+/gu, '_');
      const storagePath = `users/${authUser.uid}/${APPLICATION_FILES_STORAGE_PREFIX}/${getFavoriteDocId(key)}/${Date.now()}_${safeName}`;
      setUploadProgress(progressKey, {
        status: 'uploading',
        percent: 0,
        fileName: file.name,
        message: 'Firebase Storage에 업로드 중',
      });

      let attachment;
      try {
        const uploaded = await uploadFileToStorage({
          file,
          storagePath,
          ownerKey: key,
          onProgress: percent => {
            setUploadProgress(progressKey, {
              status: 'uploading',
              percent,
              fileName: file.name,
              message: 'Firebase Storage에 업로드 중',
            });
          },
        });

        attachment = {
          name: file.name,
          type: file.type || '',
          size: file.size || 0,
          url: uploaded.url,
          storagePath: uploaded.storagePath,
          storage: 'firebase_storage',
          uploadedAt: new Date().toISOString(),
        };
      } catch (storageErr) {
        if (!isRecoverableStorageUploadError(storageErr)) throw storageErr;
        console.warn('Firebase Storage upload blocked. Falling back to Firestore blob storage:', storageErr);

        const blobId = `application_${getFavoriteDocId(key)}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const base64 = await readFileAsBase64(file, percent => {
          setUploadProgress(progressKey, {
            status: 'uploading',
            percent: Math.min(35, Math.round(percent * 0.35)),
            fileName: file.name,
            message: '임시 저장소에 저장 중',
          });
        });

        await saveBase64BlobToFirestore({
          uid: authUser.uid,
          blobId,
          base64,
          name: file.name,
          type: file.type || 'application/octet-stream',
          size: file.size || 0,
          kind: 'application_file',
          ownerKey: key,
          onProgress: percent => {
            setUploadProgress(progressKey, {
              status: 'uploading',
              percent: 35 + Math.round(percent * 0.65),
              fileName: file.name,
              message: '임시 저장소에 저장 중',
            });
          },
        });

        attachment = {
          name: file.name,
          type: file.type || '',
          size: file.size || 0,
          blobId,
          storage: 'firestore_fallback',
          uploadedAt: new Date().toISOString(),
        };
      }

      updateFavoriteMeta(job, {
        attachments: [
          ...(Array.isArray(job.attachments) ? job.attachments : []),
          attachment,
        ],
      });
      clearUploadProgress(progressKey);
    } catch (err) {
      console.error('지원서 파일 업로드 실패:', err);
      setUploadProgress(progressKey, {
        status: 'error',
        percent: 0,
        fileName: file.name,
        message: err?.message || '파일 첨부에 실패했어요.',
      });
    }
  }

  async function openAttachmentFile(file) {
    try {
      if (file.url) {
        window.open(file.url, '_blank', 'noopener,noreferrer');
        return;
      }
      if (file.storagePath) {
        const url = await getDownloadURL(storageRef(storage, file.storagePath));
        window.open(url, '_blank', 'noopener,noreferrer');
        return;
      }
      if (!file.blobId) return;

      const stored = await loadFirestoreBlob(authUser?.uid, file.blobId);
      openBlobInNewTab(stored.blob, stored.name || file.name);
    } catch (err) {
      console.error('첨부 파일 열기 실패:', err);
      window.alert('첨부 파일을 여는 데 실패했어요. 잠시 뒤 다시 시도해보세요.');
    }
  }

  async function requestPageSnapshot(job) {
    if (!authUser) return;
    const key = getFavoriteKey(job);
    if (!key || !job.url) return;

    const pageSnapshot = buildQueuedPageSnapshot(key, 'manual');
    await savePageSnapshotRequest(job, key, pageSnapshot);

    updateFavoriteMeta(job, {
      pageSnapshot,
    });
  }

  async function savePageSnapshotRequest(job, key, pageSnapshot) {
    if (!authUser) return;
    const requestId = pageSnapshot.requestId || getFavoriteDocId(key);
    const now = pageSnapshot.updatedAt || new Date().toISOString();
    const payload = {
      requestId,
      favoriteKey: key,
      favoriteDocId: getFavoriteDocId(key),
      url: job.url,
      title: job.title || '',
      company: getDisplayCompanyName(job),
      source: job.source || '',
      ownerUid: authUser.uid,
      status: 'queued',
      reason: pageSnapshot.reason || 'manual',
      queueDate: pageSnapshot.queueDate || getTodayInputValue(),
      requestedAt: pageSnapshot.requestedAt || now,
      updatedAt: now,
    };

    await setDoc(userDoc(authUser.uid, SNAPSHOT_REQUESTS_COLLECTION, requestId), {
      ...payload,
      syncedAt: serverTimestamp(),
    }, { merge: true });
  }

  async function openPageSnapshot(job) {
    if (!authUser) return;
    const snapshot = job.pageSnapshot || {};
    if (!snapshot.url && !snapshot.storagePath && !snapshot.blobId) return;

    try {
      if (snapshot.url || snapshot.storagePath) {
        const url = snapshot.url || await getDownloadURL(storageRef(storage, snapshot.storagePath));
        setSnapshotViewer({
          url,
          title: `${job.title || '공고'} 스냅샷`,
          revokeOnClose: false,
        });
        return;
      }

      const stored = await loadFirestoreBlob(authUser.uid, snapshot.blobId);
      const objectUrl = URL.createObjectURL(stored.blob);
      setSnapshotViewer({
        url: objectUrl,
        title: stored.name || `${job.title || '공고'} 스냅샷`,
        revokeOnClose: true,
      });
    } catch (err) {
      console.error('공고 스냅샷 열기 실패:', err);
      window.alert('스냅샷 이미지를 여는 데 실패했어요. 잠시 뒤 다시 시도해보세요.');
    }
  }

  async function loadResumeMaster(uid) {
    try {
      const snap = await getDoc(userDoc(uid, RESUME_MASTER_COLLECTION, RESUME_MASTER_DOC));
      const next = snap.exists()
        ? normalizeResumeMaster(normalizeFirestoreValue(snap.data()))
        : getDefaultResumeMaster();
      setResumeMaster(next);
    } catch (err) {
      console.warn('Resume master load failed:', err);
      setResumeStatus('이력 마스터를 불러오지 못했어.');
    }
  }

  async function saveResumeMaster(uid, resume) {
    if (!uid) return;
    setResumeSaving(true);
    setResumeStatus('');
    try {
      const next = normalizeResumeMaster(resume);
      await setDoc(userDoc(uid, RESUME_MASTER_COLLECTION, RESUME_MASTER_DOC), {
        ...stripUndefinedFields(next),
        ownerUid: uid,
        updatedAt: new Date().toISOString(),
        syncedAt: serverTimestamp(),
      }, { merge: true });
      setResumeMaster(next);
      setResumeStatus('저장됨');
    } catch (err) {
      console.error('Resume master save failed:', err);
      setResumeStatus('저장 실패');
    } finally {
      setResumeSaving(false);
    }
  }

  async function uploadResumePdf(uid, file) {
    if (!uid || !file) return;
    setResumeUploadState({ status: 'uploading', percent: 0, fileName: file.name, message: 'PDF 읽는 중' });
    try {
      if (!/pdf/i.test(file.type) && !/\.pdf$/i.test(file.name)) {
        throw new Error('PDF 파일만 이력 마스터 자동 분해를 지원해.');
      }
      const extractedText = await extractPdfText(file);
      setResumeUploadState({ status: 'uploading', percent: 45, fileName: file.name, message: 'Storage에 원본 저장 중' });
      const safeName = file.name.replace(/[^\p{L}\p{N}._-]+/gu, '_');
      const uploaded = await uploadFileToStorage({
        file,
        storagePath: `users/${uid}/${RESUME_FILES_STORAGE_PREFIX}/${Date.now()}_${safeName}`,
        ownerKey: uid,
        onProgress: percent => {
          setResumeUploadState({
            status: 'uploading',
            percent: 45 + Math.round(percent * 0.45),
            fileName: file.name,
            message: 'Storage에 원본 저장 중',
          });
        },
      });

      const draft = buildResumeDraftFromText(extractedText, file.name);
      const now = new Date().toISOString();
      const next = normalizeResumeMaster({
        ...resumeMaster,
        sourceDocuments: [
          ...(resumeMaster.sourceDocuments || []),
          {
            name: file.name,
            type: file.type || 'application/pdf',
            size: file.size || 0,
            storagePath: uploaded.storagePath,
            url: uploaded.url,
            extractedAt: now,
            textPreview: extractedText.slice(0, 2500),
          },
        ],
        parsedSections: draft.sections,
        draftExperiences: [
          ...((resumeMaster.draftExperiences || []).filter(item => item.source !== file.name)),
          ...draft.experiences,
        ],
        rawResumeText: extractedText,
        updatedAt: now,
      });
      setResumeMaster(next);
      await saveResumeMaster(uid, next);
      setResumeUploadState({ status: 'done', percent: 100, fileName: file.name, message: 'PDF를 이력 초안으로 분해했어.' });
      window.setTimeout(() => setResumeUploadState(null), 2500);
    } catch (err) {
      console.error('Resume PDF upload failed:', err);
      setResumeUploadState({
        status: 'error',
        percent: 0,
        fileName: file.name,
        message: err?.message || 'PDF 분석에 실패했어.',
      });
    }
  }

  async function loadJobAnalyses(uid) {
    try {
      const snap = await getDocs(userCollection(uid, JOB_ANALYSES_COLLECTION));
      setAnalysisMap(Object.fromEntries(
        snap.docs.map(item => [item.id, normalizeFirestoreValue(item.data())])
      ));
    } catch (err) {
      console.warn('Job analyses load failed:', err);
    }
  }

  async function loadAnalysisRequests(uid) {
    try {
      const snap = await getDocs(userCollection(uid, ANALYSIS_REQUESTS_COLLECTION));
      setAnalysisRequestMap(Object.fromEntries(
        snap.docs.map(item => [item.id, normalizeFirestoreValue(item.data())])
      ));
    } catch (err) {
      console.warn('Analysis requests load failed:', err);
    }
  }

  async function requestJobAnalysis(job) {
    if (!authUser) return;
    const key = getFavoriteKey(job);
    if (!key) return;
    const analysisId = getFavoriteDocId(key);
    const now = new Date().toISOString();
    const payload = {
      requestId: analysisId,
      analysisId,
      favoriteKey: key,
      favoriteDocId: analysisId,
      ownerUid: authUser.uid,
      status: 'queued',
      progressStage: 'queued',
      progressPercent: 8,
      progressLabel: '분석 요청을 저장했어. 로컬 Codex 에이전트 실행을 기다리는 중이야.',
      job: stripUndefinedFields(serializeAnalysisJob(job)),
      resumeSnapshot: buildResumeSnapshot(resumeMaster),
      evidencePolicy: {
        requireSourceLabels: true,
        allowedClaimTypes: ['verified', 'user_provided', 'inferred', 'unknown'],
        unknownWhenNoEvidence: true,
      },
      requestedAt: now,
      updatedAt: now,
      syncedAt: serverTimestamp(),
    };
    await setDoc(userDoc(authUser.uid, ANALYSIS_REQUESTS_COLLECTION, analysisId), payload, { merge: true });
    setAnalysisRequestMap(prev => ({ ...prev, [analysisId]: normalizeFirestoreValue(payload) }));
  }

  function closeSnapshotViewer() {
    setSnapshotViewer(prev => {
      if (prev?.url && prev.revokeOnClose) URL.revokeObjectURL(prev.url);
      return null;
    });
  }

  function changeViewMode(nextMode) {
    setViewMode(nextMode);
    setSelectedFavoriteKey('');
    if (!authUser && AUTH_REQUIRED_VIEW_MODES.has(nextMode)) {
      requireAuth('이 메뉴는 로그인 후 사용할 수 있어. 공고 탐색은 로그인 없이도 계속 볼 수 있어.');
      return;
    }
    scrollToResults();
  }

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
        <div className="rounded-xl border border-gray-200 bg-white px-5 py-4 text-sm text-gray-500 shadow-sm">
          로그인 상태 확인 중...
        </div>
      </div>
    );
  }

  if (isAdminRoute) {
    return (
      <Suspense fallback={<LoadingGrid />}>
        <AdminRouteView
          authUser={authUser}
          authStatus={adminAuthStatus}
          stats={adminStats}
          loading={adminLoading}
          error={adminError}
          companyClassification={companyClassification}
          companyClassificationStatus={companyClassificationStatus}
          companyClassificationSavingKey={companyClassificationSavingKey}
          applicationStatuses={APPLICATION_STATUS_OPTIONS}
          onSubmit={handleAdminAuthSubmit}
          onRefresh={loadAdminStats}
          onSaveCompanyClassification={saveCompanyClassification}
          onBackfillCompanyClassifications={backfillCompanyClassifications}
          onSignOut={handleSignOut}
        />
      </Suspense>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* 헤더 */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-lg font-bold text-gray-900">구직 공고 모아보기</h1>
            <ViewTabs
              viewMode={viewMode}
              favoriteCount={savedFavoriteJobs.length}
              hiddenCount={hiddenJobs.length}
              onChange={changeViewMode}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
            {lastUpdated && (
              <span className="text-xs text-gray-400 hidden sm:block">
                마지막 업데이트: {formatTime(lastUpdated)}
              </span>
            )}
            <SearchSettingsPanel
              settings={searchSettings}
              onSave={saveSearchSettings}
              saving={settingsSaving}
              status={settingsStatus}
              compact
            />
            <button
              onClick={loadJobs}
              className="text-xs border border-gray-200 rounded-lg px-3 py-1.5 hover:bg-gray-50 text-gray-600"
            >
              새로고침
            </button>
            {authUser ? (
              <button
                type="button"
                onClick={handleSignOut}
                className="text-xs border border-gray-200 rounded-lg px-3 py-1.5 hover:bg-gray-50 text-gray-500"
              >
                로그아웃
              </button>
            ) : (
              <button
                type="button"
                onClick={() => requireAuth('저장한 공고와 이력 마스터를 쓰려면 로그인해줘.')}
                className="text-xs rounded-lg bg-gray-900 px-3 py-1.5 text-white hover:bg-gray-800"
              >
                로그인
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-6">
        {!authUser && showAuthPanel && !authRequiredView && (
          <div className="mb-5 rounded-xl border border-gray-200 bg-white p-4">
            <AuthScreen
              mode={authMode}
              status={authStatus}
              onModeChange={setAuthMode}
              onSubmit={handleAuthSubmit}
              onPasswordReset={handlePasswordReset}
              compact
              onCancel={() => {
                setShowAuthPanel(false);
                setAuthStatus('');
              }}
            />
          </div>
        )}

        {listView && (
          <SearchBar
            keyword={filters.keyword}
            onKeywordChange={keyword => updateFilters(prev => ({ ...prev, keyword }))}
            onClear={() => updateFilters(prev => ({ ...prev, keyword: '' }))}
          />
        )}

        {loadError && (
          <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-800">
            {loadError}
          </div>
        )}

        {listView && (
          <FilterSidebar
            filters={filters}
            onChange={updateFilters}
            totalCount={displayJobs.length}
          />
        )}

        {/* 공고 목록 */}
        <div className="min-w-0">
          {/* 정렬 + 카운트 */}
          <div className="flex items-center justify-between mb-4">
            <p className="text-sm text-gray-500">
              <span className="font-semibold text-gray-800">{headlineCount}</span>개
              <span className="ml-2 text-xs text-gray-400">
              {showingFavorites ? '저장한 공고' : viewMode === 'today' ? '오늘 새 공고' : showingHidden ? '숨긴 공고' : showingCalendar ? '마감 캘린더' : showingCompanies ? '관심기업' : showingResume ? '이력 경험 카드' : `${currentPageIndex + 1}페이지`}
              </span>
              {listView && hiddenJobs.length > 0 && (
                <span className="ml-2 text-xs text-gray-400">
                  숨김 {hiddenJobs.length}개
                </span>
              )}
            </p>
            <div className="flex items-center gap-2">
              {listView && (
                <PageControls
                  pageNumber={currentPageIndex + 1}
                  hasPrevious={hasPreviousPage}
                  hasNext={hasNextPage}
                  loading={pageLoading}
                  onPrevious={goToPreviousPage}
                  onNext={goToNextPage}
                  compact
                />
              )}
              <select
                value={sortBy}
                onChange={e => {
                  setLoading(true);
                  setSortBy(e.target.value);
                }}
                className="text-sm border border-gray-200 rounded-lg px-3 py-1.5 bg-white focus:outline-none"
              >
                {SORT_OPTIONS.map(option => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </div>
          </div>

          {authRequiredView ? (
            <AuthRequiredPanel
              mode={authMode}
              status={authStatus}
              onModeChange={setAuthMode}
              onSubmit={handleAuthSubmit}
              onPasswordReset={handlePasswordReset}
              onBack={() => {
                setViewMode('all');
                setShowAuthPanel(false);
                setAuthStatus('');
              }}
            />
          ) : showingCompanies ? (
            <Suspense fallback={<LoadingGrid />}>
              <InterestedCompaniesBoardView
                companies={interestedCompanies}
                companyInput={companyInput}
                onInputChange={setCompanyInput}
                onAdd={addInterestedCompany}
                onRemove={removeInterestedCompany}
              />
            </Suspense>
          ) : showingCalendar ? (
            <Suspense fallback={<LoadingGrid />}>
              <CalendarBoard jobs={favoriteDisplayJobs} onOpenJob={openSavedJob} />
            </Suspense>
          ) : viewMode === 'resume' ? (
            <Suspense fallback={<LoadingGrid />}>
              <ResumeMasterBoardView
                resume={resumeMaster}
                saving={resumeSaving}
                status={resumeStatus}
                uploadState={resumeUploadState}
                onChange={setResumeMaster}
                onSave={() => saveResumeMaster(authUser.uid, resumeMaster)}
                onUploadPdf={file => uploadResumePdf(authUser.uid, file)}
              />
            </Suspense>
          ) : showingAdmin ? (
            <Suspense fallback={<LoadingGrid />}>
              <AdminRouteView
                embedded
                authUser={authUser}
                stats={adminStats}
                loading={adminLoading}
                error={adminError}
                companyClassification={companyClassification}
                companyClassificationStatus={companyClassificationStatus}
                companyClassificationSavingKey={companyClassificationSavingKey}
                applicationStatuses={APPLICATION_STATUS_OPTIONS}
                onRefresh={loadAdminStats}
                onSaveCompanyClassification={saveCompanyClassification}
                onBackfillCompanyClassifications={backfillCompanyClassifications}
              />
            </Suspense>
          ) : showingHidden ? (
            <Suspense fallback={<LoadingGrid />}>
              <HiddenJobsBoardView
                jobs={hiddenJobs}
                onRestore={restoreHiddenJob}
              />
            </Suspense>
          ) : loading && listView ? (
            <LoadingGrid />
          ) : showingFavorites ? (
            <Suspense fallback={<LoadingGrid />}>
              <SavedJobsBoardView
                groups={favoriteStatusGroups}
                selectedJob={selectedFavoriteJob}
                isFavoriteJob={isFavoriteJob}
                onToggleFavorite={toggleFavorite}
                onSelectJob={openSavedJob}
                onBackToList={closeSavedJobDetail}
                onUpdateFavorite={updateFavoriteMeta}
                onAddManualJob={addManualFavoriteJob}
                onUploadAttachment={uploadApplicationFile}
                uploadProgressMap={uploadProgressMap}
                onOpenAttachment={openAttachmentFile}
                onRequestSnapshot={requestPageSnapshot}
                onOpenSnapshot={openPageSnapshot}
                analyses={analysisMap}
                analysisRequests={analysisRequestMap}
                onRequestAnalysis={requestJobAnalysis}
                applicationStatuses={APPLICATION_STATUS_OPTIONS}
                getFavoriteKey={getFavoriteKey}
                getFavoriteDocId={getFavoriteDocId}
              />
            </Suspense>
          ) : displayJobs.length === 0 ? (
              <EmptyState hasJobs={jobs.length > 0} />
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                {displayJobs.map(job => (
                  <JobCard
                    key={job.favoriteKey || job._docId || job.id}
                    job={job}
                    isFavorite={isFavoriteJob(job)}
                    onToggleFavorite={toggleFavorite}
                    onHide={requestHideJob}
                  />
                ))}
              </div>
              {listView && (
                <PageControls
                  pageNumber={currentPageIndex + 1}
                  hasPrevious={hasPreviousPage}
                  hasNext={hasNextPage}
                  loading={pageLoading}
                  onPrevious={goToPreviousPage}
                  onNext={goToNextPage}
                />
              )}
            </>
          )}
        </div>
      </main>
      {pendingHideJob && (
        <HideReasonModal
          job={pendingHideJob}
          options={HIDE_REASON_OPTIONS}
          onCancel={() => setPendingHideJob(null)}
          onConfirm={confirmHideJob}
        />
      )}
      {snapshotViewer && (
        <SnapshotViewerModal
          snapshot={snapshotViewer}
          onClose={closeSnapshotViewer}
        />
      )}
    </div>
  );
}

async function loadMatchingJobsPage({
  filters,
  sortBy,
  hiddenMap = {},
  todayOnly = false,
  recommendationContext = {},
  startToken = '',
  carry = [],
}) {
  const activeFilters = hasActiveFilters(filters);
  const batchSize = activeFilters ? FILTER_SCAN_BATCH_SIZE : JOB_PAGE_SIZE;
  const candidates = carry.filter(job => (
    isDisplayableJob(job, hiddenMap)
    && (!todayOnly || isTodayNewJob(job))
  ));
  let nextPageToken = startToken;
  let scannedBatches = 0;

  while (candidates.length < JOB_PAGE_SIZE && scannedBatches < MAX_FILTER_SCAN_BATCHES) {
    const batch = await loadJobsViaRestPage(nextPageToken, batchSize);
    candidates.push(...batch.jobs.filter(job => (
      matchesFilters(job, filters)
      && isDisplayableJob(job, hiddenMap)
      && (!todayOnly || isTodayNewJob(job))
    )));
    nextPageToken = batch.nextPageToken;
    scannedBatches += 1;

    if (!nextPageToken) break;
  }

  const prepared = prepareJobsForDisplay(candidates, sortBy, filters.keyword, recommendationContext);
  const jobs = prepared.slice(0, JOB_PAGE_SIZE);
  const overflow = prepared.slice(JOB_PAGE_SIZE);

  return {
    jobs,
    overflow,
    nextPageToken,
    hasMore: overflow.length > 0 || Boolean(nextPageToken),
  };
}

async function loadJobsViaRestPage(pageToken = '', pageSize = JOB_PAGE_SIZE) {
  const endpoint = new URL(
    `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/(default)/documents/jobs`
  );
  endpoint.searchParams.set('key', firebaseConfig.apiKey);
  endpoint.searchParams.set('pageSize', String(pageSize));
  endpoint.searchParams.set('orderBy', 'crawledAt desc');
  if (pageToken) endpoint.searchParams.set('pageToken', pageToken);

  const response = await fetch(endpoint.toString());

  if (!response.ok) {
    throw new Error(`Firestore REST read failed: ${response.status}`);
  }

  const data = await response.json();
  const jobs = (data.documents || []).map(document => ({
      ...decodeFirestoreFields(document.fields || {}),
      _docId: document.name.split('/').pop(),
      _createTime: document.createTime || '',
      _updateTime: document.updateTime || '',
    }));

  return {
    jobs,
    nextPageToken: data.nextPageToken || '',
  };
}

async function loadJobsViaSdkPage({ filters, sortBy, hiddenMap = {}, todayOnly = false, recommendationContext = {} }) {
  const q = query(
    collection(db, 'jobs'),
    orderBy('crawledAt', 'desc'),
    limit(FILTER_SCAN_BATCH_SIZE)
  );
  const snap = await getDocs(q);
  const prepared = prepareJobsForDisplay(
    snap.docs.map(d => ({ ...d.data(), _docId: d.id }))
      .filter(job => (
        matchesFilters(job, filters)
        && isDisplayableJob(job, hiddenMap)
        && (!todayOnly || isTodayNewJob(job))
      )),
    sortBy,
    filters.keyword,
    recommendationContext
  );

  return {
    jobs: prepared.slice(0, JOB_PAGE_SIZE),
    overflow: prepared.slice(JOB_PAGE_SIZE),
    nextPageToken: '',
    hasMore: prepared.length > JOB_PAGE_SIZE,
  };
}

function decodeFirestoreFields(fields) {
  return Object.fromEntries(
    Object.entries(fields).map(([key, value]) => [key, decodeFirestoreValue(value)])
  );
}

function decodeFirestoreValue(value) {
  if (!value) return null;
  if ('stringValue' in value) return value.stringValue;
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return Number(value.doubleValue);
  if ('booleanValue' in value) return value.booleanValue;
  if ('timestampValue' in value) return value.timestampValue;
  if ('nullValue' in value) return null;
  if ('arrayValue' in value) return (value.arrayValue.values || []).map(decodeFirestoreValue);
  if ('mapValue' in value) return decodeFirestoreFields(value.mapValue.fields || {});
  if ('referenceValue' in value) return value.referenceValue;
  if ('bytesValue' in value) return value.bytesValue;
  if ('geoPointValue' in value) return value.geoPointValue;
  return null;
}

function stripRuntimeFields(settings) {
  const { updatedAt, ...rest } = settings;
  return rest;
}

function uploadFileToStorage({ file, storagePath, ownerKey, onProgress }) {
  return new Promise((resolve, reject) => {
    const fileRef = storageRef(storage, storagePath);
    const uploadTask = uploadBytesResumable(fileRef, file, {
      contentType: file.type || 'application/octet-stream',
      customMetadata: {
        ownerKey: ownerKey || '',
        originalName: file.name || '',
      },
    });

    uploadTask.on(
      'state_changed',
      snapshot => {
        const percent = snapshot.totalBytes
          ? Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100)
          : 0;
        onProgress?.(percent);
      },
      reject,
      async () => {
        try {
          const url = await getDownloadURL(uploadTask.snapshot.ref);
          resolve({
            url,
            storagePath: uploadTask.snapshot.ref.fullPath,
          });
        } catch (err) {
          reject(err);
        }
      }
    );
  });
}

function isRecoverableStorageUploadError(err) {
  const code = String(err?.code || '').toLowerCase();
  const message = String(err?.message || err || '').toLowerCase();
  return (
    code.includes('unauthorized')
    || code.includes('quota')
    || code.includes('unknown')
    || message.includes('403')
    || message.includes('402')
    || message.includes('billing')
    || message.includes('permission')
    || message.includes('quota')
  );
}

function readFileAsBase64(file, onProgress) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onprogress = event => {
      if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100));
    };
    reader.onerror = () => reject(reader.error || new Error('파일을 읽지 못했어요.'));
    reader.onload = () => {
      const result = String(reader.result || '');
      resolve(result.includes(',') ? result.split(',')[1] : result);
    };
    reader.readAsDataURL(file);
  });
}

async function saveBase64BlobToFirestore({ uid, blobId, base64, name, type, size, kind, ownerKey, onProgress }) {
  if (!uid) throw new Error('로그인이 필요해요.');
  const chunks = [];
  for (let index = 0; index < base64.length; index += FIRESTORE_FILE_CHUNK_SIZE) {
    chunks.push(base64.slice(index, index + FIRESTORE_FILE_CHUNK_SIZE));
  }

  const now = new Date().toISOString();
  await setDoc(userDoc(uid, FILE_BLOBS_COLLECTION, blobId), {
    blobId,
    name,
    type,
    size,
    kind,
    ownerKey,
    ownerUid: uid,
    chunkCount: chunks.length,
    createdAt: now,
    updatedAt: now,
  }, { merge: true });

  for (let index = 0; index < chunks.length; index += 1) {
    await setDoc(userDoc(uid, FILE_BLOBS_COLLECTION, blobId, 'chunks', String(index).padStart(4, '0')), {
      index,
      data: chunks[index],
    });
    onProgress?.(Math.round(((index + 1) / chunks.length) * 100));
  }
}

async function loadFirestoreBlob(uid, blobId) {
  if (!uid) throw new Error('로그인이 필요해요.');
  const metaSnap = await getDoc(userDoc(uid, FILE_BLOBS_COLLECTION, blobId));
  const chunksRef = userCollection(uid, FILE_BLOBS_COLLECTION, blobId, 'chunks');
  if (!metaSnap.exists()) throw new Error('저장된 파일 정보를 찾지 못했어요.');

  const meta = normalizeFirestoreValue(metaSnap.data());
  const chunksSnap = await getDocs(query(
    chunksRef,
    orderBy('index', 'asc')
  ));
  const base64 = chunksSnap.docs.map(snapshot => snapshot.data().data || '').join('');
  if (!base64) throw new Error('저장된 파일 조각을 찾지 못했어요.');

  return {
    ...meta,
    blob: base64ToBlob(base64, meta.type || 'application/octet-stream'),
  };
}

function base64ToBlob(base64, type) {
  const binary = atob(base64);
  const arrays = [];
  for (let offset = 0; offset < binary.length; offset += 1024) {
    const slice = binary.slice(offset, offset + 1024);
    const bytes = new Uint8Array(slice.length);
    for (let index = 0; index < slice.length; index += 1) {
      bytes[index] = slice.charCodeAt(index);
    }
    arrays.push(bytes);
  }
  return new Blob(arrays, { type });
}

function openBlobInNewTab(blob, name = 'attachment') {
  const url = URL.createObjectURL(blob);
  const tab = window.open(url, '_blank', 'noopener,noreferrer');
  if (!tab) {
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
  }
  window.setTimeout(() => URL.revokeObjectURL(url), 60 * 1000);
}

const FAVORITE_JOB_FIELDS = [
  'id',
  '_docId',
  'title',
  'company',
  'location',
  'experience',
  'minExperience',
  'maxExperience',
  'careerType',
  'skills',
  'deadline',
  'url',
  'description',
  'isRemote',
  'employmentType',
  'salary',
  'sourceName',
  'viaSource',
  'source',
  'crawledAt',
  'alternateUrls',
  'mergedSources',
  'duplicateCount',
  'duplicateGroupId',
  'duplicateGroupType',
  'duplicateCanonicalId',
  'isDuplicateCanonical',
  'isDuplicateHidden',
  'groupLabel',
  'groupChildren',
  'attachments',
  'pageSnapshot',
  'interviewRounds',
  'interviewPrep',
];

const LIVE_FAVORITE_JOB_FIELDS = [
  'id',
  '_docId',
  'title',
  'company',
  'location',
  'experience',
  'minExperience',
  'maxExperience',
  'careerType',
  'skills',
  'deadline',
  'url',
  'description',
  'isRemote',
  'employmentType',
  'salary',
  'sourceName',
  'viaSource',
  'source',
  'crawledAt',
  'alternateUrls',
  'mergedSources',
  'duplicateCount',
  'duplicateGroupId',
  'duplicateGroupType',
  'duplicateCanonicalId',
  'isDuplicateCanonical',
  'isDuplicateHidden',
  'groupLabel',
  'groupChildren',
];

function buildLiveJobLookup(jobs = []) {
  const lookup = new Map();
  jobs.forEach(job => {
    getJobLookupKeys(job).forEach(key => {
      if (!lookup.has(key)) lookup.set(key, job);
    });
  });
  return lookup;
}

function mergeFavoriteWithLiveJob(savedJob, liveJobLookup) {
  const liveJob = getJobLookupKeys(savedJob)
    .map(key => liveJobLookup.get(key))
    .find(Boolean);
  if (!liveJob) return savedJob;

  const merged = { ...savedJob };
  LIVE_FAVORITE_JOB_FIELDS.forEach(field => {
    const value = liveJob[field];
    if (value !== undefined && value !== null && value !== '') {
      merged[field] = value;
    }
  });
  merged.favoriteKey = savedJob.favoriteKey || getFavoriteKey(savedJob);
  return merged;
}

function getJobLookupKeys(job) {
  if (!job) return [];
  const keys = [
    job.favoriteKey,
    getVisibleDedupKey(job),
    getLooseVisibleDedupKey(job),
    getRoleOnlyVisibleDedupKey(job),
    job._docId,
    job.id,
    job.url,
  ];
  for (const item of Array.isArray(job.alternateUrls) ? job.alternateUrls : []) {
    keys.push(typeof item === 'string' ? item : item?.url);
  }
  return Array.from(new Set(keys.map(key => String(key || '').trim()).filter(Boolean)));
}

function loadFavoriteMap() {
  try {
    const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) return {};

    const parsed = JSON.parse(raw);
    const entries = Array.isArray(parsed)
      ? parsed.map(job => [getFavoriteKey(job), job])
      : Object.entries(parsed);

    return Object.fromEntries(
      entries
        .map(([key, job]) => {
          const favoriteKey = job?.favoriteKey || key || getFavoriteKey(job);
          return favoriteKey ? [favoriteKey, withFavoriteDefaults({ ...job, favoriteKey })] : null;
        })
        .filter(Boolean)
    );
  } catch (err) {
    console.warn('저장한 공고 로딩 실패:', err);
    return {};
  }
}

function saveFavoriteMap(next) {
  try {
    localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(next));
  } catch (err) {
    console.warn('저장한 공고 저장 실패:', err);
  }
}

function loadHiddenMap() {
  try {
    const raw = localStorage.getItem(HIDDEN_STORAGE_KEY);
    if (!raw) return {};

    const parsed = JSON.parse(raw);
    const entries = Array.isArray(parsed)
      ? parsed.map(job => [getHiddenKey(job), job])
      : Object.entries(parsed);

    return Object.fromEntries(
      entries.flatMap(([key, job]) => expandHiddenEntry(key, job))
    );
  } catch (err) {
    console.warn('숨긴 공고 로딩 실패:', err);
    return {};
  }
}

function saveHiddenMap(next) {
  try {
    localStorage.setItem(HIDDEN_STORAGE_KEY, JSON.stringify(next));
  } catch (err) {
    console.warn('숨긴 공고 저장 실패:', err);
  }
}

function loadInterestedCompaniesFromLocal() {
  try {
    const raw = localStorage.getItem(INTERESTED_COMPANIES_STORAGE_KEY);
    if (!raw) return [];
    return normalizeInterestedCompanies(JSON.parse(raw));
  } catch (err) {
    console.warn('관심기업 로딩 실패:', err);
    return [];
  }
}

function saveInterestedCompaniesToLocal(companies) {
  try {
    localStorage.setItem(INTERESTED_COMPANIES_STORAGE_KEY, JSON.stringify(companies));
  } catch (err) {
    console.warn('관심기업 저장 실패:', err);
  }
}

function userDoc(uid, ...segments) {
  return doc(db, 'users', uid, ...segments);
}

function userCollection(uid, ...segments) {
  return collection(db, 'users', uid, ...segments);
}

async function saveInterestedCompaniesToFirebase(uid, companies) {
  if (!uid) return;
  await setDoc(userDoc(uid, INTERESTED_COMPANIES_COLLECTION, INTERESTED_COMPANIES_DOC), {
    companies: normalizeInterestedCompanies(companies),
    updatedAt: serverTimestamp(),
  }, { merge: true });
}

function normalizeInterestedCompanies(companies) {
  const seen = new Set();
  return (Array.isArray(companies) ? companies : [])
    .map(company => String(company || '').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .filter(company => {
      const key = normalizeCompactForDedupe(company);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

async function loadFavoriteMapFromFirebase(uid) {
  if (!uid) return {};
  const userSnap = await getDocs(userCollection(uid, FAVORITES_COLLECTION));
  const entries = userSnap.docs
    .map(snapshot => {
      const favorite = withFavoriteDefaults(normalizeFirestoreValue(snapshot.data()));
      const favoriteKey = favorite.favoriteKey || getFavoriteKey(favorite);
      return favoriteKey ? [favoriteKey, { ...favorite, favoriteKey }] : null;
    })
    .filter(Boolean);

  return Object.fromEntries(entries);
}

async function loadHiddenMapFromFirebase(uid) {
  if (!uid) return {};
  const userSnap = await getDocs(userCollection(uid, HIDDEN_COLLECTION));
  const entries = userSnap.docs
    .flatMap(snapshot => {
      const hidden = normalizeFirestoreValue(snapshot.data());
      return expandHiddenEntry(hidden.hiddenKey || snapshot.id, hidden);
    })
    .filter(Boolean);

  return Object.fromEntries(entries);
}

async function syncLocalFavoritesToFirebase(uid, localFavorites, firebaseFavorites) {
  const jobsToSync = Object.entries(localFavorites)
    .filter(([key, job]) => (
      !firebaseFavorites[key]
      || getFavoriteTimestamp(job) > getFavoriteTimestamp(firebaseFavorites[key])
    ))
    .map(([, job]) => job);

  if (jobsToSync.length === 0) return;

  const results = await Promise.allSettled(
    jobsToSync.map(job => saveFavoriteJobToFirebase(uid, job))
  );
  results.forEach(result => {
    if (result.status === 'rejected') {
      logFavoritePersistenceError('migration', result.reason);
    }
  });
}

async function syncLocalHiddenToFirebase(uid, localHidden, firebaseHidden) {
  const jobsToSync = getUniqueHiddenEntries(localHidden)
    .filter(([key, job]) => (
      !firebaseHidden[key]
      || getHiddenTimestamp(job) > getHiddenTimestamp(firebaseHidden[key])
    ))
    .map(([, job]) => job);

  if (jobsToSync.length === 0) return;

  const results = await Promise.allSettled(
    jobsToSync.map(job => saveHiddenJobToFirebase(uid, job))
  );
  results.forEach(result => {
    if (result.status === 'rejected') {
      logHiddenPersistenceError('migration', result.reason);
    }
  });
}

async function saveFavoriteJobToFirebase(uid, job) {
  if (!uid) return;
  const favoriteKey = getFavoriteKey(job);
  if (!favoriteKey) return;

  const now = new Date().toISOString();
  const favorite = withFavoriteDefaults({
    ...job,
    favoriteKey,
    updatedAt: job.updatedAt || job.statusUpdatedAt || job.savedAt || now,
  });

  await setDoc(userDoc(uid, FAVORITES_COLLECTION, getFavoriteDocId(favoriteKey)), {
    ...stripUndefinedFields(favorite),
    ownerUid: uid,
    syncedAt: serverTimestamp(),
  }, { merge: true });
}

async function saveHiddenJobToFirebase(uid, job) {
  if (!uid) return;
  const hiddenKey = getHiddenKey(job);
  if (!hiddenKey) return;

  const now = new Date().toISOString();
  const hidden = {
    ...job,
    hiddenKey,
    updatedAt: job.updatedAt || job.hiddenAt || now,
  };

  await setDoc(userDoc(uid, HIDDEN_COLLECTION, getHiddenDocId(hiddenKey)), {
    ...stripUndefinedFields(hidden),
    ownerUid: uid,
    syncedAt: serverTimestamp(),
  }, { merge: true });
}

async function deleteFavoriteFromFirebase(uid, favoriteKey) {
  if (!uid || !favoriteKey) return;
  await deleteDoc(userDoc(uid, FAVORITES_COLLECTION, getFavoriteDocId(favoriteKey)));
}

async function deleteHiddenFromFirebase(uid, hiddenKey) {
  if (!uid || !hiddenKey) return;
  await deleteDoc(userDoc(uid, HIDDEN_COLLECTION, getHiddenDocId(hiddenKey)));
}

function mergeFavoriteMaps(base = {}, incoming = {}) {
  const merged = { ...base };

  Object.entries(incoming || {}).forEach(([key, job]) => {
    if (!key || !job) return;
    const favorite = withFavoriteDefaults({ ...job, favoriteKey: job.favoriteKey || key });
    if (!merged[key] || getFavoriteTimestamp(favorite) >= getFavoriteTimestamp(merged[key])) {
      merged[key] = favorite;
    }
  });

  return merged;
}

function mergeHiddenMaps(base = {}, incoming = {}) {
  const merged = { ...base };

  Object.entries(incoming || {}).forEach(([key, job]) => {
    if (!key || !job) return;
    expandHiddenEntry(key, job).forEach(([alias, hidden]) => {
      if (!merged[alias] || getHiddenTimestamp(hidden) >= getHiddenTimestamp(merged[alias])) {
        merged[alias] = hidden;
      }
    });
  });

  return merged;
}

function getFavoriteTimestamp(job) {
  if (!job) return 0;
  return Math.max(
    parseFavoriteTime(job.updatedAt),
    parseFavoriteTime(job.statusUpdatedAt),
    parseFavoriteTime(job.syncedAt),
    parseFavoriteTime(job.savedAt)
  );
}

function getHiddenTimestamp(job) {
  if (!job) return 0;
  return Math.max(
    parseFavoriteTime(job.updatedAt),
    parseFavoriteTime(job.syncedAt),
    parseFavoriteTime(job.hiddenAt)
  );
}

function parseFavoriteTime(value) {
  if (!value) return 0;
  if (typeof value.toDate === 'function') return value.toDate().getTime();
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function getFavoriteDocId(favoriteKey) {
  const input = String(favoriteKey || 'favorite');
  let hashA = 5381;
  let hashB = 52711;

  for (let index = 0; index < input.length; index += 1) {
    const char = input.charCodeAt(index);
    hashA = ((hashA * 33) ^ char) >>> 0;
    hashB = ((hashB * 33) + char) >>> 0;
  }

  return `favorite_${hashA.toString(36)}_${hashB.toString(36)}`;
}

function getHiddenDocId(hiddenKey) {
  return getFavoriteDocId(hiddenKey).replace(/^favorite_/, 'hidden_');
}

function normalizeFirestoreValue(value) {
  if (Array.isArray(value)) {
    return value.map(normalizeFirestoreValue);
  }
  if (value && typeof value.toDate === 'function') {
    return value.toDate().toISOString();
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, normalizeFirestoreValue(item)])
    );
  }
  return value;
}

function stripUndefinedFields(value) {
  if (Array.isArray(value)) {
    return value
      .map(stripUndefinedFields)
      .filter(item => item !== undefined);
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .map(([key, item]) => [key, stripUndefinedFields(item)])
        .filter(([, item]) => item !== undefined)
    );
  }
  return value === undefined ? undefined : value;
}

function logFavoritePersistenceError(action, err) {
  console.warn(`Saved jobs Firebase ${action} failed:`, err);
}

function logHiddenPersistenceError(action, err) {
  console.warn(`Hidden jobs Firebase ${action} failed:`, err);
}

function serializeFavoriteJob(job, favoriteKey) {
  const now = new Date().toISOString();
  const saved = withFavoriteDefaults({ favoriteKey, savedAt: now, updatedAt: now });

  for (const field of FAVORITE_JOB_FIELDS) {
    if (job[field] !== undefined) saved[field] = job[field];
  }

  return saved;
}

function serializeHiddenJob(job, hiddenKey, reason = 'not_interested') {
  const now = new Date().toISOString();
  const hidden = {
    hiddenKey,
    hideReason: reason,
    hiddenAt: now,
    updatedAt: now,
    displayCompany: getDisplayCompanyName(job),
  };

  for (const field of FAVORITE_JOB_FIELDS) {
    if (job[field] !== undefined) hidden[field] = job[field];
  }

  return hidden;
}

function withFavoriteDefaults(job) {
  return {
    applicationStatus: 'watching',
    plannedDate: '',
    appliedDate: '',
    resultDate: '',
    rejectedDate: '',
    applicationMemo: '',
    attachments: [],
    pageSnapshot: null,
    interviewRounds: [{ id: 'round_1', label: '1? ??', date: '', memo: '' }],
    interviewPrep: {
      companyResearch: '',
      roleFit: '',
      expectedQuestions: '',
      answers: '',
      questionsToAsk: '',
      followUp: '',
    },
    resultReminderSentFor: '',
    resultReminderSentAt: '',
    ...job,
  };
}

function getAuthErrorMessage(err) {
  const code = String(err?.code || '');
  if (code.includes('auth/email-already-in-use')) return '?? ??? ?????. ????? ???? ?.';
  if (code.includes('auth/invalid-credential') || code.includes('auth/wrong-password')) return '??? ?? ????? ?? ??.';
  if (code.includes('auth/user-not-found')) return '??? ??? ?? ???.';
  if (code.includes('auth/weak-password')) return '????? 6? ???? ???.';
  if (code.includes('auth/invalid-email')) return '??? ??? ????.';
  return err?.message || '??? ?? ? ??? ???.';
}

async function extractPdfText(file) {
  const pdfjsLib = await loadPdfJs();
  const data = new Uint8Array(await file.arrayBuffer());
  const pdf = await pdfjsLib.getDocument({ data }).promise;
  const pages = [];
  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    const content = await page.getTextContent();
    const text = content.items
      .map(item => item.str || '')
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (text) pages.push(text);
  }
  const extracted = pages.join('\n\n');
  if (!extracted.trim()) throw new Error('PDF?? ???? ?? ???. ???? PDF? OCR ??? ???.');
  return extracted;
}

async function loadPdfJs() {
  if (!pdfJsLoader) {
    pdfJsLoader = Promise.all([
      import('pdfjs-dist/legacy/build/pdf.mjs'),
      import('pdfjs-dist/legacy/build/pdf.worker.mjs?url'),
    ]).then(([pdfjsLib, workerModule]) => {
      pdfjsLib.GlobalWorkerOptions.workerSrc = workerModule.default;
      return pdfjsLib;
    });
  }
  return pdfJsLoader;
}

function serializeAnalysisJob(job) {
  const fields = ['title', 'company', 'location', 'experience', 'employmentType', 'deadline', 'url', 'description', 'skills', 'source', 'sourceName', 'alternateUrls', 'mergedSources', 'crawledAt'];
  return Object.fromEntries(fields.map(field => [field, job[field]]).filter(([, value]) => value !== undefined));
}

function buildResumeSnapshot(resume) {
  const normalized = normalizeResumeMaster(resume);
  return {
    profile: normalized.profile,
    strengths: normalized.strengths,
    gaps: normalized.gaps,
    experiences: normalized.experiences,
    draftExperiences: normalized.draftExperiences.slice(0, 20),
    sourceDocuments: normalized.sourceDocuments.map(doc => ({
      name: doc.name,
      extractedAt: doc.extractedAt,
      textPreview: doc.textPreview,
    })),
    updatedAt: normalized.updatedAt || '',
  };
}

function buildQueuedPageSnapshot(favoriteKey, reason = 'manual') {
  const now = new Date().toISOString();
  return {
    status: 'queued',
    requestId: getFavoriteDocId(favoriteKey),
    reason,
    queueDate: getTodayInputValue(),
    requestedAt: now,
    updatedAt: now,
  };
}

function getTodayInputValue() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function getFavoriteKey(job) {
  if (!job) return '';
  return job.favoriteKey || getVisibleDedupKey(job) || job._docId || job.id || job.url || '';
}

function getComputedHiddenKey(job) {
  if (!job) return '';
  return getLooseVisibleDedupKey(job) || getRoleOnlyVisibleDedupKey(job) || getVisibleDedupKey(job) || job.favoriteKey || job._docId || job.id || job.url || '';
}

function getHiddenKey(job) {
  if (!job) return '';
  return job.hiddenKey || getComputedHiddenKey(job);
}

function getHiddenLookupKeys(job) {
  if (!job) return [];
  return Array.from(new Set([
    job.hiddenKey,
    job.legacyHiddenKey,
    getComputedHiddenKey(job),
    getLooseVisibleDedupKey(job),
    getRoleOnlyVisibleDedupKey(job),
    getVisibleDedupKey(job),
  ].filter(Boolean)));
}

function expandHiddenEntry(key, job) {
  if (!job) return [];

  const storedKey = job.hiddenKey || key || getComputedHiddenKey(job);
  if (!storedKey) return [];

  const aliases = getHiddenLookupKeys({ ...job, hiddenKey: storedKey });
  return aliases.map(alias => [
    alias,
    {
      ...job,
      hiddenKey: alias,
      legacyHiddenKey: alias === storedKey ? job.legacyHiddenKey : storedKey,
    },
  ]);
}

function getUniqueHiddenEntries(hiddenMap = {}) {
  const seen = new Set();
  const entries = [];

  Object.entries(hiddenMap || {}).forEach(([key, job]) => {
    if (!key || !job) return;
    const identity = getComputedHiddenKey(job) || job.legacyHiddenKey || job.hiddenKey || key;
    if (!identity || seen.has(identity)) return;
    seen.add(identity);
    entries.push([identity, { ...job, hiddenKey: identity }]);
  });

  return entries;
}

function isHiddenJob(job, hiddenMap = {}) {
  const keys = [
    getHiddenKey(job),
    getLooseVisibleDedupKey(job),
    getRoleOnlyVisibleDedupKey(job),
    getVisibleDedupKey(job),
  ].filter(Boolean);
  return keys.some(key => hiddenMap[key]);
}

function isDisplayableJob(job, hiddenMap = {}) {
  return !isHiddenJob(job, hiddenMap) && !isSuppressedDuplicateJob(job);
}

function isSuppressedDuplicateJob(job) {
  if (!job || isManualFavoriteJob(job)) return false;
  if (job.isDuplicateHidden === true) return true;
  const docId = job._docId || job.id || '';
  return Boolean(job.duplicateCanonicalId && job.duplicateCanonicalId !== docId);
}

function isManualFavoriteJob(job) {
  return Boolean(
    job?.isManual
    || String(job?.source || '') === 'manual'
    || String(job?.favoriteKey || '').startsWith('manual:')
  );
}

function buildCompanyClassificationInventory(jobs = [], savedClassifications = {}) {
  const categoryOrder = ['large', 'startup', 'foreign', 'finance', 'public', 'mid', 'small', 'nonprofit', 'unknown'];
  const byCompany = new Map();

  for (const job of jobs || []) {
    if (!job || job.isDuplicateHidden || !isOpenJob(job) || isDeveloperRole(job)) continue;

    const company = getDisplayCompanyName(job);
    const category = classifyCompany(job);
    const key = normalizeCompactForDedupe(company) || company;
    if (!key) continue;
    const saved = savedClassifications[key];
    const effectiveCategory = applySavedCompanyClassification(category, saved);

    if (!byCompany.has(key)) {
      byCompany.set(key, {
        key,
        company,
        aliases: normalizeCompanyAliases(saved?.aliases),
        primary: normalizeCompanyCategoryId(effectiveCategory.primary || effectiveCategory.primaryCategory),
        ids: [...effectiveCategory.ids],
        confidence: effectiveCategory.confidence || 0,
        status: effectiveCategory.status || 'review_needed',
        reason: effectiveCategory.reason || '',
        evidence: effectiveCategory.evidence || [],
        locked: Boolean(saved?.locked),
        reviewedByUser: Boolean(saved?.reviewedByUser),
        savedAt: saved?.updatedAt || '',
        count: 0,
        sample: job.title || '',
        sources: new Set(),
      });
    }

    const row = byCompany.get(key);
    row.count += 1;
    for (const id of effectiveCategory.ids || []) {
      const normalizedId = normalizeCompanyCategoryId(id);
      if (!row.ids.includes(normalizedId)) row.ids.push(normalizedId);
    }
    row.confidence = Math.max(row.confidence || 0, effectiveCategory.confidence || 0);
    row.status = pickCompanyReviewStatus(row.status, effectiveCategory.status);
    row.reason = row.reason || effectiveCategory.reason || '';
    row.evidence = mergeCompanyEvidence(row.evidence, effectiveCategory.evidence);
    for (const source of getJobSourceLabels(job)) row.sources.add(source);
    if (!row.sample && job.title) row.sample = job.title;
  }

  const groupMap = new Map(categoryOrder.map(id => [id, {
    id,
    label: COMPANY_CATEGORY_LABELS[id] || id,
    jobCount: 0,
    companies: [],
  }]));

  for (const row of byCompany.values()) {
    const id = groupMap.has(row.primary) ? row.primary : 'unknown';
    const group = groupMap.get(id);
    group.jobCount += row.count;
    group.companies.push({
      ...row,
      sources: Array.from(row.sources || []),
    });
  }

  const groups = [...groupMap.values()]
    .map(group => ({
      ...group,
      companies: group.companies.sort((a, b) => {
        const statusDiff = getCompanyStatusWeight(b.status) - getCompanyStatusWeight(a.status);
        if (statusDiff) return statusDiff;
        return b.count - a.count || a.company.localeCompare(b.company, 'ko');
      }),
    }))
    .filter(group => group.companies.length > 0);

  const rows = Array.from(byCompany.values());
  const reviewNeeded = rows.filter(row => ['unknown', 'review_needed', 'conflict'].includes(row.status));
  const lowConfidence = rows.filter(row => (row.confidence || 0) < 50);
  const conflicts = rows.filter(row => row.status === 'conflict');
  const unknown = rows.filter(row => row.status === 'unknown' || row.primary === 'unknown');

  return {
    totalCompanies: byCompany.size,
    groups,
    summary: {
      reviewNeeded: reviewNeeded.length,
      lowConfidence: lowConfidence.length,
      conflicts: conflicts.length,
      unknown: unknown.length,
    },
  };
}

function normalizeCompanyCategoryId(id) {
  if (!id || id === 'other') return 'unknown';
  return id;
}

function applySavedCompanyClassification(category, saved) {
  if (!saved || !Array.isArray(saved.categories) || saved.categories.length === 0) {
    return category;
  }
  const primary = normalizeCompanyCategoryId(saved.primaryCategory || saved.categories[0]);
  const ids = normalizeCompanyCategories(saved.categories, primary);
  const labels = ids.map(id => COMPANY_CATEGORY_LABELS[id] || id);
  const manuallyReviewed = Boolean(saved.locked || saved.reviewedByUser || saved.status === 'reviewed');
  return {
    ...category,
    primary,
    primaryCategory: primary,
    ids,
    categories: ids,
    labels,
    confidence: manuallyReviewed ? 100 : Math.max(Number(saved.confidence || 0), Number(category.confidence || 0)),
    status: manuallyReviewed ? 'reviewed' : (saved.status || category.status || 'review_needed'),
    reason: saved.reason || (manuallyReviewed ? '관리자 수동 검토' : category.reason),
    evidence: [
      ...(saved.signals || []).map(signal => ({
        source: signal.source || 'company-db',
        category: normalizeCompanyCategoryId(signal.mappedCategories?.[0] || primary),
        confidence: signal.confidence || saved.confidence || 100,
        reason: signal.rawLabel || saved.reason || '저장된 기업 분류',
      })),
      ...(category.evidence || []),
    ].slice(0, 8),
  };
}

function pickCompanyReviewStatus(current, next) {
  const priority = ['auto', 'reviewed', 'review_needed', 'conflict', 'unknown'];
  const currentIndex = priority.indexOf(current);
  const nextIndex = priority.indexOf(next);
  if (nextIndex < 0) return current || 'review_needed';
  if (currentIndex < 0) return next;
  return nextIndex > currentIndex ? next : current;
}

function mergeCompanyEvidence(current = [], next = []) {
  const seen = new Set();
  return [...current, ...next].filter(item => {
    const key = [item?.source, item?.category, item?.reason].join('|');
    if (seen.has(key)) return false;
    seen.add(key);
    return Boolean(item);
  }).slice(0, 6);
}

function getCompanyStatusWeight(status) {
  if (status === 'unknown') return 4;
  if (status === 'conflict') return 3;
  if (status === 'review_needed') return 2;
  if (status === 'reviewed') return 0;
  return 1;
}

function getJobSourceLabels(job) {
  return [
    job?.source,
    ...(Array.isArray(job?.mergedSources) ? job.mergedSources : []),
    ...(Array.isArray(job?.alternateUrls)
      ? job.alternateUrls.map(item => (typeof item === 'string' ? '' : item?.source))
      : []),
  ].map(source => String(source || '').replace(/^naver_/, '').trim()).filter(Boolean);
}

function buildManualCompanyClassificationPayload(company, draft = {}) {
  const primaryCategory = normalizeCompanyCategoryId(draft.primaryCategory || company.primary || 'unknown');
  const categories = normalizeCompanyCategories(draft.categories || company.ids, primaryCategory);
  return stripUndefinedFields({
    normalizedCompany: company.key,
    displayName: company.company,
    aliases: normalizeCompanyAliases(draft.aliases || company.aliases),
    primaryCategory,
    categories,
    confidence: 100,
    status: 'reviewed',
    reason: '관리자 수동 검토',
    reviewedByUser: true,
    reviewedAt: serverTimestamp(),
    locked: Boolean(draft.locked),
    updatedAt: serverTimestamp(),
    sourceSummary: {
      bestSource: 'admin',
      bestEvidenceUrl: '',
      sourceCount: Array.isArray(company.sources) ? company.sources.length : 0,
      conflictCount: company.status === 'conflict' ? 1 : 0,
    },
    signals: [
      {
        source: 'admin',
        rawLabel: 'manual-review',
        mappedCategories: categories,
        confidence: 100,
        evidenceUrl: '',
        sourceJobIds: [],
      },
      ...(company.evidence || []).slice(0, 5),
    ],
  });
}

function buildAutoCompanyClassificationPayload(company) {
  const primaryCategory = normalizeCompanyCategoryId(company.primary || 'unknown');
  const categories = normalizeCompanyCategories(company.ids, primaryCategory);
  return stripUndefinedFields({
    normalizedCompany: company.key,
    displayName: company.company,
    aliases: normalizeCompanyAliases(company.aliases),
    primaryCategory,
    categories,
    confidence: company.confidence || 0,
    status: company.status || 'review_needed',
    reason: company.reason || '',
    reviewedByUser: false,
    updatedAt: serverTimestamp(),
    sourceSummary: {
      bestSource: company.evidence?.[0]?.source || '',
      bestEvidenceUrl: '',
      sourceCount: Array.isArray(company.sources) ? company.sources.length : 0,
      conflictCount: company.status === 'conflict' ? 1 : 0,
    },
    signals: (company.evidence || []).slice(0, 8).map(item => ({
      source: item.source || 'local',
      rawLabel: item.reason || '',
      mappedCategories: [normalizeCompanyCategoryId(item.category)],
      confidence: item.confidence || company.confidence || 0,
      evidenceUrl: '',
      sourceJobIds: [],
    })),
  });
}

function normalizeCompanyCategories(categories = [], primary = 'unknown') {
  const ids = [
    primary,
    ...(Array.isArray(categories) ? categories : []),
  ]
    .map(normalizeCompanyCategoryId)
    .filter(id => COMPANY_CATEGORY_LABELS[id]);
  return Array.from(new Set(ids)).slice(0, 6);
}

function normalizeCompanyAliases(aliases = []) {
  if (!Array.isArray(aliases)) return [];
  return Array.from(new Set(
    aliases
      .map(alias => String(alias || '').trim())
      .filter(Boolean)
  )).slice(0, 12);
}

function scrollToResults() {
  window.requestAnimationFrame(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
}

function prepareJobsForDisplay(items, sortBy, keyword, recommendationContext = {}) {
  const result = dedupeVisibleJobs(items);
  result.sort((a, b) => compareJobs(a, b, sortBy, keyword, recommendationContext));
  return result;
}

function prepareFavoriteJobsForDisplay(items, sortBy, keyword, recommendationContext = {}) {
  const manualJobs = [];
  const regularJobs = [];

  for (const job of items || []) {
    if (isManualFavoriteJob(job)) manualJobs.push(job);
    else regularJobs.push(job);
  }

  const result = [...dedupeVisibleJobs(regularJobs), ...manualJobs];
  result.sort((a, b) => compareJobs(a, b, sortBy, keyword, recommendationContext));
  return result;
}

function groupFavoriteJobsByStatus(jobs) {
  return APPLICATION_STATUS_OPTIONS.map(option => ({
    ...option,
    jobs: jobs.filter(job => (job.applicationStatus || 'watching') === option.value),
  }));
}

function hasActiveFilters(filters) {
  return (
    getSelectedFilters(filters.companyCategory).length > 0 ||
    getSelectedFilters(filters.experience).length > 0 ||
    getSelectedFilters(filters.location).length > 0 ||
    getSelectedFilters(filters.workSetting).length > 0 ||
    getSelectedFilters(filters.employmentType).length > 0 ||
    getSelectedFilters(filters.internPeriod).length > 0 ||
    (filters.skills || []).length > 0 ||
    Boolean(String(filters.keyword || '').trim())
  );
}

function matchesFilters(job, filters, options = {}) {
  if (job?.isDuplicateHidden) return false;
  if (options.requireOpen !== false && !isOpenJob(job)) return false;
  if (isDeveloperRole(job)) return false;

  const companyCategories = getSelectedFilters(filters.companyCategory);
  const experiences = getSelectedFilters(filters.experience);
  const locations = getSelectedFilters(filters.location);
  const workSettings = getSelectedFilters(filters.workSetting);
  const employmentTypes = getSelectedFilters(filters.employmentType);
  const internPeriods = getSelectedFilters(filters.internPeriod);

  if (
    companyCategories.length > 0 &&
    !companyCategories.some(category => classifyCompany(job).ids.includes(category))
  ) {
    return false;
  }
  if (
    experiences.length > 0 &&
    !experiences.some(experience => job.experience?.includes(experience))
  ) {
    return false;
  }
  if (
    locations.length > 0 &&
    !locations.some(location => matchesLocationGroup(job, location))
  ) {
    return false;
  }
  if (
    workSettings.length > 0 &&
    !workSettings.some(setting => matchesWorkSetting(job, setting))
  ) {
    return false;
  }
  if (
    employmentTypes.length > 0 &&
    !employmentTypes.some(type => job.employmentType?.includes(type))
  ) {
    return false;
  }
  if (
    internPeriods.length > 0 &&
    !internPeriods.some(period => classifyInternPeriod(job).ids.includes(period))
  ) {
    return false;
  }
  if ((filters.skills || []).length > 0) {
    const text = `${job.title || ''} ${job.company || ''} ${job.description || ''} ${(job.skills || []).join(' ')}`.toLowerCase();
    if (!filters.skills.some(skill => text.includes(String(skill).toLowerCase()))) {
      return false;
    }
  }

  return !filters.keyword || matchesKeyword(job, filters.keyword);
}

function isDeveloperRole(job) {
  const title = String(job?.title || '');
  const strongDev = HARD_DEV_ROLE_PATTERNS.some(pattern => pattern.test(title));
  if (!strongDev) return false;
  if (NON_DEV_CONTEXT_PATTERNS.some(pattern => pattern.test(title))) return false;

  const supportRole = NON_DEV_SUPPORT_PATTERNS.some(pattern => pattern.test(title));
  const unmistakableDev = /backend|front[-\s]?end|software\s+engineer|developer|devops|firmware|백엔드|프론트엔드|서버\s*개발|웹\s*개발|앱\s*개발|개발자|엔지니어/i.test(title);
  if (supportRole && !unmistakableDev) return false;
  return unmistakableDev || !supportRole;
}

function isOpenJob(job) {
  const deadlineTime = getDeadlineEndOfDayTime(job?.deadline);
  if (!Number.isFinite(deadlineTime)) return true;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return deadlineTime >= today.getTime();
}

function matchesKeyword(job, keyword) {
  const tokens = tokenize(keyword);
  if (tokens.length === 0) return true;
  const text = buildSearchText(job);
  return tokens.every(token => text.includes(token));
}

function compareJobs(a, b, sortBy, keyword, recommendationContext = {}) {
  if (sortBy === 'latest') return compareLatest(a, b);
  if (sortBy === 'deadline') return compareDeadline(a, b) || compareLatest(a, b);
  if (sortBy === 'business') return scoreBusinessRole(b) - scoreBusinessRole(a) || compareRecommended(a, b, keyword, recommendationContext);
  if (sortBy === 'careerLow') return compareNumber(getCareerValue(a), getCareerValue(b)) || compareLatest(a, b);
  if (sortBy === 'company') return compareText(getDisplayCompanyName(a), getDisplayCompanyName(b)) || compareLatest(a, b);
  return compareRecommended(a, b, keyword, recommendationContext);
}

function compareRecommended(a, b, keyword, recommendationContext = {}) {
  return scoreRecommended(b, keyword, recommendationContext) - scoreRecommended(a, keyword, recommendationContext) || compareLatest(a, b);
}

function scoreRecommended(job, keyword, recommendationContext = {}) {
  const tokens = tokenize(keyword);
  const title = normalizeText(job.title);
  const company = normalizeText(getDisplayCompanyName(job));
  const location = normalizeText(job.location);
  const text = buildSearchText(job);
  let score = scoreCompanyCategory(job) + scoreBusinessRole(job);

  for (const token of tokens) {
    if (title.includes(token)) score += 50;
    else if (company.includes(token)) score += 30;
    else if (location.includes(token)) score += 20;
    else if (text.includes(token)) score += 10;
    else score -= 100;
  }

  score += getDeadlineScore(job);
  score += getRecencyScore(job);
  score += scoreInternFit(job);
  score += Math.min(getSourceQuality(job), 10);
  score += getPersonalizedScore(job, recommendationContext);
  return score;
}

function scoreBusinessRole(job) {
  const text = buildSearchText(job);
  let score = 0;
  for (const keyword of BUSINESS_ROLE_KEYWORDS) {
    if (text.includes(keyword)) score += 8;
  }
  for (const keyword of DEV_ROLE_KEYWORDS) {
    if (text.includes(keyword)) score -= 4;
  }
  return score;
}

function scoreCompanyCategory(job) {
  const category = classifyCompany(job);
  let score = COMPANY_RECOMMENDATION_WEIGHTS[category.primary] || 0;

  if (category.ids.includes('finance') && category.primary !== 'finance') score += 3;
  if (category.ids.includes('foreign') && category.primary !== 'foreign') score += 3;
  if (category.ids.includes('unknown') || category.ids.includes('other')) score -= 2;

  return score;
}

function scoreInternFit(job) {
  const period = classifyInternPeriod(job);
  let score = 0;

  if (String(job.employmentType || '').includes('인턴')) score += 10;
  if (period.ids.includes('summer')) score += 10;
  if (period.ids.includes('conversion')) score += 4;
  if (period.ids.includes('unknown')) score -= 1;

  return score;
}

function buildRecommendationContext(favoriteMap = {}, hiddenMap = {}, interestedCompanies = []) {
  const favoriteJobs = Object.values(favoriteMap || {});
  const hiddenJobs = Object.values(hiddenMap || {});
  return {
    interestedCompanies: normalizeInterestedCompanies(interestedCompanies),
    favoriteCompanies: new Set(favoriteJobs.map(getDisplayCompanyName).map(normalizeCompactForDedupe).filter(Boolean)),
    favoriteRoleTokens: new Set(favoriteJobs.flatMap(job => getRoleTokens(job.title))),
    hiddenCompaniesByReason: groupHiddenSignals(hiddenJobs, job => normalizeCompactForDedupe(getDisplayCompanyName(job))),
    hiddenRoleTokensByReason: groupHiddenSignals(hiddenJobs, job => getRoleTokens(job.title)),
    hiddenLocationsByReason: groupHiddenSignals(hiddenJobs, job => normalizeCompactForDedupe(job.location)),
  };
}

function groupHiddenSignals(hiddenJobs, signalGetter) {
  const result = {};
  for (const job of hiddenJobs) {
    const reason = job.hideReason || 'not_interested';
    const signals = signalGetter(job);
    const values = Array.isArray(signals) ? signals : [signals];
    if (!result[reason]) result[reason] = new Set();
    values.filter(Boolean).forEach(value => result[reason].add(value));
  }
  return result;
}

function getPersonalizedScore(job, context = {}) {
  let score = 0;
  const companyKey = normalizeCompactForDedupe(getDisplayCompanyName(job));
  const locationKey = normalizeCompactForDedupe(job.location);
  const roleTokens = getRoleTokens(job.title);
  const interestedMatch = getInterestedCompanyMatch(job, context.interestedCompanies || []);

  if (interestedMatch) score += 30;
  if (companyKey && context.favoriteCompanies?.has(companyKey)) score += 10;
  if (roleTokens.some(token => context.favoriteRoleTokens?.has(token))) score += 6;

  if (companyKey && context.hiddenCompaniesByReason?.company?.has(companyKey)) score -= 35;
  if (locationKey && context.hiddenLocationsByReason?.location?.has(locationKey)) score -= 18;
  if (roleTokens.some(token => context.hiddenRoleTokensByReason?.role?.has(token))) score -= 18;
  if (context.hiddenRoleTokensByReason?.career?.size && /경력|[3-9]\s*년|10\s*년/i.test(`${job.title || ''} ${job.experience || ''}`)) score -= 15;
  if (context.hiddenRoleTokensByReason?.overseas?.size && /미국|일본|해외|비자|usa|japan|global/i.test(buildSearchText(job))) score -= 18;
  if (context.hiddenRoleTokensByReason?.unclear_company?.size && getDisplayCompanyName(job) === '회사명 확인 필요') score -= 18;

  return score;
}

function getRecommendationReasons(job, context = {}) {
  const reasons = [];
  const category = classifyCompany(job);
  const period = classifyInternPeriod(job);
  const interestedMatch = getInterestedCompanyMatch(job, context.interestedCompanies || []);

  if (isTodayNewJob(job)) reasons.push('오늘 신규');
  if (interestedMatch) reasons.push(`관심기업 ${interestedMatch}`);
  if (String(job.employmentType || '').includes('인턴') || /\bintern(?:ship)?\b|인턴/i.test(job.title || '')) reasons.push('인턴');
  if (period.ids.includes('summer')) reasons.push('여름방학');
  if (period.ids.includes('conversion')) reasons.push('전환형');
  if (scoreBusinessRole(job) > 0) reasons.push('문과 직무');
  if (!['unknown', 'other'].includes(category.primary)) reasons.push(COMPANY_CATEGORY_LABELS[category.primary] || category.labels[0]);
  if (getDeadlineScore(job) >= 6) reasons.push('마감 임박');
  if ((job.duplicateCount || 0) > 1 || (job.alternateUrls || []).length > 1) reasons.push(`중복 ${job.duplicateCount || job.alternateUrls.length}곳`);

  return Array.from(new Set(reasons)).slice(0, 4);
}

const COMPANY_CATEGORY_LABELS = {
  large: '대기업',
  startup: '스타트업',
  foreign: '외국계',
  mid: '중견/브랜드',
  small: '중소기업',
  finance: '금융권',
  public: '공공기관',
  nonprofit: '비영리/협회',
  unknown: '검토필요',
  other: '검토필요',
};

function getInterestedCompanyMatch(job, interestedCompanies = []) {
  const company = normalizeCompactForDedupe(getDisplayCompanyName(job));
  const title = normalizeCompactForDedupe(job.title);
  return interestedCompanies.find(item => {
    const key = normalizeCompactForDedupe(item);
    return key && (company.includes(key) || title.includes(key));
  }) || '';
}

function getRoleTokens(value) {
  const stopwords = new Set(['채용', '모집', '인턴', '신입', '경력', '정규직', '계약직', '지원', '담당', '사원']);
  return String(value || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .split(/\s+/)
    .map(token => token.trim())
    .filter(token => token.length >= 2 && !stopwords.has(token))
    .slice(0, 12);
}

function isTodayNewJob(job) {
  if (isSuppressedDuplicateJob(job)) return false;
  const firstSeen = job?.firstSeenAt || job?.createdAt || '';
  if (!firstSeen && Number(job?.duplicateCount || 1) > 1) return false;
  const time = Date.parse(firstSeen || job?._createTime || job?.crawledAt || '');
  if (!Number.isFinite(time)) return false;
  return getKstDateKey(time) === getKstDateKey(Date.now());
}

function getKstDateKey(time) {
  return new Date(Number(time) + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function getDeadlineScore(job) {
  const time = getDeadlineTime(job);
  if (!Number.isFinite(time)) return 0;
  const days = (time - Date.now()) / (24 * 60 * 60 * 1000);
  if (days < 0) return -10;
  if (days <= 3) return 10;
  if (days <= 7) return 6;
  if (days <= 14) return 3;
  return 1;
}

function getRecencyScore(job) {
  const time = Date.parse(job.crawledAt || '');
  if (!Number.isFinite(time)) return 0;
  const days = (Date.now() - time) / (24 * 60 * 60 * 1000);
  if (days <= 1) return 10;
  if (days <= 3) return 7;
  if (days <= 7) return 4;
  return 1;
}

function compareLatest(a, b) {
  return compareNumber(Date.parse(b.crawledAt || ''), Date.parse(a.crawledAt || ''));
}

function compareDeadline(a, b) {
  const aTime = getDeadlineTime(a);
  const bTime = getDeadlineTime(b);
  if (aTime === bTime) return 0;
  return aTime < bTime ? -1 : 1;
}

function compareNumber(a, b) {
  const safeA = Number.isFinite(a) ? a : Number.POSITIVE_INFINITY;
  const safeB = Number.isFinite(b) ? b : Number.POSITIVE_INFINITY;
  if (safeA === safeB) return 0;
  return safeA - safeB;
}

function compareText(a, b) {
  return String(a || '').localeCompare(String(b || ''), 'ko');
}

function getDeadlineTime(job) {
  const time = getDeadlineEndOfDayTime(job.deadline);
  if (!Number.isFinite(time)) return Number.POSITIVE_INFINITY;
  return time;
}

function getDeadlineEndOfDayTime(value) {
  if (!value) return Number.NaN;
  const parts = parseDeadlineParts(value);
  if (parts) {
    return new Date(parts.year, parts.month - 1, parts.day, 23, 59, 59, 999).getTime();
  }

  const raw = String(value).trim();
  const time = Date.parse(raw);
  if (!Number.isFinite(time)) return Number.NaN;
  const date = new Date(time);
  date.setHours(23, 59, 59, 999);
  return date.getTime();
}

function getCareerValue(job) {
  if (Number.isFinite(job.minExperience)) return job.minExperience;
  const text = `${job.experience || ''} ${job.title || ''} ${job.employmentType || ''}`;
  if (/인턴|신입|경력무관|무관|\bintern(?:ship)?\b/i.test(text)) return 0;
  if (/1\s*년|1년/.test(text)) return 1;
  if (/2\s*년|2년/.test(text)) return 2;
  if (/3\s*년|3년/.test(text)) return 3;
  if (/5\s*년|5년/.test(text)) return 5;
  if (/경력/i.test(text)) return 50;
  return Number.POSITIVE_INFINITY;
}

function buildSearchText(job) {
  const category = classifyCompany(job);
  const internPeriod = classifyInternPeriod(job);
  const workSetting = classifyWorkSetting(job);
  return normalizeText([
    job.title,
    getDisplayCompanyName(job),
    job.location,
    job.experience,
    job.employmentType,
    job.description,
    ...category.labels,
    ...internPeriod.labels,
    ...workSetting.labels,
    ...(job.skills || []),
  ].join(' '));
}

function getSelectedFilters(value) {
  if (Array.isArray(value)) return value.filter(item => item && item !== 'all');
  if (!value || value === 'all') return [];
  return [value];
}

function dedupeVisibleJobs(items) {
  const groups = new Map();
  const keyIndex = new Map();

  for (const job of items) {
    const key = getVisibleDedupKey(job);
    const looseKey = getLooseVisibleDedupKey(job);
    const roleOnlyKey = getRoleOnlyVisibleDedupKey(job);
    const keys = [key, looseKey, roleOnlyKey].filter(Boolean);
    let groupKey = keys.map(item => keyIndex.get(item)).find(Boolean);

    if (!groupKey) {
      groupKey = looseKey || roleOnlyKey || key || `single::${job._docId || job.id || job.url}`;
      groups.set(groupKey, job);
    } else {
      groups.set(groupKey, mergeVisibleDuplicateJobs(groups.get(groupKey), job));
    }

    for (const item of keys) {
      keyIndex.set(item, groupKey);
    }
  }

  return Array.from(groups.values());
}

const TITLE_DEDUP_STOPWORDS = new Set([
  '채용',
  '채용공고',
  '모집',
  '공고',
  '인턴',
  'intern',
  'internship',
  '신입',
  '경력',
  '경력무관',
  '무관',
  '정규직',
  '계약직',
  '파견직',
  '프리랜서',
  '체험형',
  '전환형',
  '채용연계형',
  '채용전환형',
  'assistant',
  '어시스턴트',
  '담당',
  '담당자',
  '부문',
  '분야',
  '직무',
  '포지션',
  '공개채용',
  '수시채용',
  '상시채용',
  '대졸',
  '대졸신입',
  'junior',
  '주니어',
  'junior급',
  '주니어급',
  '채용형',
  '년',
  '및',
  '외',
  '전체',
  '월',
  '일',
  '까지',
  '정규직전환형',
]);

const IMPORTANT_SHORT_DEDUP_TOKENS = new Set([
  '일본',
  '북미',
  '중동',
  '대만',
  '미국',
  '중국',
  '홍콩',
  '국내',
  '해외',
  '영어',
  '중국어',
  '일본어',
  '스페인',
  '스페인어',
  '생산',
  '품질',
  '계기',
  '보전',
  '기계',
  '계전',
  'ad',
  'cw',
  'md',
  'ra',
  'hr',
  'pr',
  'qa',
  'qc',
  'ae',
  'am',
  'po',
  'pm',
]);

function getVisibleDedupKey(job) {
  const displayCompany = getDisplayCompanyName(job);
  const hasDisplayCompany = displayCompany && displayCompany !== '회사명 확인 필요';
  const company = hasDisplayCompany ? normalizeCompanyForDedupe(displayCompany) : '';
  const title = company ? normalizeTitleForDedupe(job.title, displayCompany) : normalizeCompactForDedupe(job.title);
  const employmentSignal = getDedupeEmploymentSignal(job);

  if (title && company) {
    return `company-title::${company}::${title}::${employmentSignal}`;
  }
  if (title) return `title::${title}::${employmentSignal}`;

  return `single::${job._docId || job.id || job.url || `${job.source || ''}-${job.company || ''}-${job.crawledAt || ''}`}`;
}

function getLooseVisibleDedupKey(job) {
  const displayCompany = getDisplayCompanyName(job);
  if (!displayCompany || displayCompany === '회사명 확인 필요') return '';

  const company = normalizeCompanyForDedupe(displayCompany);
  const titleTokens = splitDedupeWords(job.title)
    .map(token => normalizeDedupeToken(token))
    .filter(Boolean)
    .filter(token => !TITLE_DEDUP_STOPWORDS.has(token))
    .filter(token => !company.includes(normalizeCompactForDedupe(token)))
    .filter(token => !/^\d{1,4}$/.test(token));

  const compactTokens = Array.from(new Set(titleTokens)).sort();
  const meaningful = compactTokens.filter(token => token.length >= 3 || IMPORTANT_SHORT_DEDUP_TOKENS.has(token));
  if (!company || meaningful.length < 2) return '';

  return `loose-company-title::${company}::${meaningful.join('')}::${getDedupeEmploymentSignal(job)}`;
}

function getRoleOnlyVisibleDedupKey(job) {
  const displayCompany = getDisplayCompanyName(job);
  if (!displayCompany || displayCompany === '회사명 확인 필요') return '';

  const company = normalizeCompanyForDedupe(displayCompany);
  const title = normalizeTitleForDedupe(job.title, displayCompany);
  if (!company || !title || title.length < 4) return '';

  const meaningful = splitDedupeWords(job.title)
    .map(token => normalizeDedupeToken(token))
    .filter(Boolean)
    .filter(token => !TITLE_DEDUP_STOPWORDS.has(token))
    .filter(token => !company.includes(normalizeCompactForDedupe(token)))
    .filter(token => token.length >= 3 || IMPORTANT_SHORT_DEDUP_TOKENS.has(token));

  if (new Set(meaningful).size < 2) return '';
  return `role-only-company-title::${company}::${title}`;
}

function mergeVisibleDuplicateJobs(a, b) {
  const primary = getJobQualityScore(a) >= getJobQualityScore(b) ? a : b;
  const secondary = primary === a ? b : a;
  const alternateUrls = mergeAlternateUrls(primary, secondary);
  const mergedSources = Array.from(new Set([
    ...(Array.isArray(primary.mergedSources) ? primary.mergedSources : []),
    primary.source,
    ...(Array.isArray(secondary.mergedSources) ? secondary.mergedSources : []),
    secondary.source,
  ].filter(Boolean)));

  return {
    ...primary,
    alternateUrls,
    mergedSources,
    duplicateCount: Math.max(
      Number(primary.duplicateCount || 1),
      Number(secondary.duplicateCount || 1),
      alternateUrls.length
    ),
  };
}

function mergeAlternateUrls(primary, secondary) {
  const links = [];
  addAlternateUrl(links, primary.url, primary.source);
  for (const item of Array.isArray(primary.alternateUrls) ? primary.alternateUrls : []) {
    addAlternateUrl(links, typeof item === 'string' ? item : item?.url, typeof item === 'string' ? '' : item?.source);
  }
  addAlternateUrl(links, secondary.url, secondary.source);
  for (const item of Array.isArray(secondary.alternateUrls) ? secondary.alternateUrls : []) {
    addAlternateUrl(links, typeof item === 'string' ? item : item?.url, typeof item === 'string' ? '' : item?.source);
  }
  return links;
}

function addAlternateUrl(links, url, source) {
  if (!url || links.some(item => item.url === url)) return;
  links.push({ url, source: source || '' });
}

function getJobQualityScore(job) {
  let score = 0;
  if (job.company) score += 5;
  if (job.title) score += 5;
  if (job.url) score += 4;
  if (job.deadline) score += 3;
  if (job.location) score += 2;
  if (job.experience) score += 2;
  if (Array.isArray(job.skills)) score += Math.min(job.skills.length, 5);
  if (job.viaSource !== 'naver' && !String(job.source || '').startsWith('naver_')) score += 6;
  score += getSourceQuality(job);
  score += Math.min(getRecencyScore(job), 5);
  return score;
}

function getSourceQuality(job) {
  const source = String(job.source || '').replace(/^naver_/, '');
  const quality = {
    saramin: 10,
    jobkorea: 9,
    incruit: 9,
    wanted: 8,
    catch: 8,
    linkareer: 7,
    remember: 7,
    superookie: 6,
    indieswork: 6,
    jasoseol: 5,
    samsung: 10,
    lgcareers: 10,
    lotte: 10,
    navercareers: 10,
    kakaocareers: 10,
    toss: 10,
    cj: 10,
    skcareers: 10,
    naver: 3,
  };
  return quality[source] || 1;
}

function normalizeDeadline(value) {
  if (!value) return '';
  const parts = parseDeadlineParts(value);
  if (parts) return `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;

  const time = Date.parse(value);
  if (Number.isFinite(time)) return new Date(time).toISOString().slice(0, 10);
  return String(value).trim().slice(0, 20);
}

function parseDeadlineParts(value) {
  const raw = String(value || '').trim();
  const match = raw.match(/(20\d{2})\D{0,4}(\d{1,2})\D{0,4}(\d{1,2})/);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

function normalizeCompanyForDedupe(value) {
  const normalized = normalizeCompactForDedupe(
    String(value || '')
      .replace(/\(주\)|㈜|주식회사|유한회사|유한책임회사|재단법인|사단법인|\(유\)|주\)/gi, '')
  );

  const aliases = [
    [/^(kb|케이비)자산운용/, 'kb자산운용'],
    [/^(bat|비에이티).*|.*비에이티.*/, '비에이티'],
    [/^앱솔브랩.*/, '앱솔브랩'],
    [/^한국서부발전.*/, '한국서부발전'],
    [/^센랩.*/, '센랩'],
    [/^미소.*/, '미소'],
    [/^더그로스.*/, '더그로스'],
    [/^앳홈.*/, '앳홈'],
    [/^데이원컴퍼니.*/, '데이원컴퍼니'],
  ];

  return aliases.find(([pattern]) => pattern.test(normalized))?.[1] || normalized;
}

function normalizeCompactForDedupe(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

function normalizeTitleForDedupe(value, companyName = '') {
  const companyTokens = new Set(splitDedupeWords(companyName).map(normalizeDedupeToken).filter(Boolean));
  const tokens = splitDedupeWords(value)
    .map(token => normalizeDedupeToken(token))
    .filter(Boolean)
    .filter(token => !companyTokens.has(token))
    .filter(token => !TITLE_DEDUP_STOPWORDS.has(token))
    .filter(token => !/^\d{4}$/.test(token))
    .filter(token => !/^\d+(기|차|년)$/.test(token));

  return Array.from(new Set(tokens)).sort().join('');
}

function normalizeDedupeToken(token) {
  const normalized = normalizeCompactForDedupe(token)
    .replace(/^20\d{2}년?$/, '')
    .replace(/^\d{1,2}월$/, '')
    .replace(/^\d{1,2}일$/, '')
    .replace(/^naver$/, '네이버')
    .replace(/^naverz$/, '네이버제트')
    .replace(/^kakao$/, '카카오')
    .replace(/^anua$/, '아누아')
    .replace(/^정규직전환형$/, '전환형')
    .replace(/^전환형인턴$/, '전환형')
    .replace(/^채용형$/, '전환형')
    .replace(/^채용연계$/, '전환형')
    .replace(/^채용전환$/, '전환형')
    .replace(/^채용전환형$/, '전환형')
    .replace(/^주니어$/, 'junior')
    .replace(/^리서치어시스턴트$/, 'ra')
    .replace(/^researchassistant$/, 'ra');

  if (/^\d+$/.test(normalized)) return '';
  return normalized;
}

function splitDedupeWords(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/\(주\)|㈜|주식회사|유한회사|유한책임회사|재단법인|사단법인/gi, ' ')
    .replace(/[\[\](){}【】〈〉<>]/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .split(/\s+/)
    .map(token => token.trim())
    .filter(token => token.length >= 2);
}

function getDedupeEmploymentSignal(job) {
  const title = String(job.title || '');
  if (/인턴|\bintern(?:ship)?\b|체험형|채용연계형|채용전환형|전환형/i.test(title)) return 'intern';
  if (/신입|newcomer|entry/i.test(title)) return 'newcomer';

  const text = `${job.description || ''} ${job.experience || ''} ${job.employmentType || ''}`;
  if (/인턴|\bintern(?:ship)?\b|체험형|채용연계형|채용전환형|전환형/i.test(text)) return 'intern';
  if (/신입|newcomer|entry/i.test(text)) return 'newcomer';
  if (/계약|contract/i.test(text)) return 'contract';
  return 'general';
}

function tokenize(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^p{L}p{N}]+/gu, ' ')
    .split(/s+/)
    .map(token => token.trim())
    .filter(Boolean);
}

function normalizeText(value) {
  return String(value || '').toLowerCase();
}
