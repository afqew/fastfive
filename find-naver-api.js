const { chromium } = require('playwright');

const TARGET_URL = 'https://s.search.naver.com/p/career/47/search.naver?query=프론트엔드+채용공고&so=relevance.desc&where=pc_bridge_list';

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36',
  });
  const page = await context.newPage();

  const captured = [];

  // 모든 네트워크 요청 모니터링
  page.on('request', req => {
    const url = req.url();
    const type = req.resourceType();
    // XHR, fetch, 또는 json 관련 요청만 캡처
    if (type === 'xhr' || type === 'fetch' || url.includes('json') || url.includes('api') || url.includes('career')) {
      captured.push({ type, url, method: req.method() });
    }
  });

  page.on('response', async res => {
    const url = res.url();
    const contentType = res.headers()['content-type'] || '';
    if (contentType.includes('application/json') || contentType.includes('text/json')) {
      try {
        const text = await res.text();
        if (text.length > 100 && text.length < 500000) {
          console.log('\n=== JSON 응답 발견 ===');
          console.log('URL:', url);
          console.log('응답 미리보기:', text.substring(0, 500));
          console.log('==================\n');
        }
      } catch {}
    }
  });

  console.log('페이지 로딩 중...');
  try {
    await page.goto(TARGET_URL, { waitUntil: 'networkidle', timeout: 20000 });
  } catch (e) {
    console.log('타임아웃 (정상)');
  }

  await page.waitForTimeout(3000);

  console.log('\n=== 캡처된 XHR/Fetch 요청 목록 ===');
  captured.forEach(r => console.log(`[${r.method}][${r.type}] ${r.url}`));

  // HTML에서 공고 데이터 직접 파싱 시도
  const jobCount = await page.evaluate(() => {
    const items = document.querySelectorAll('.recruit_item, .list_item, [class*="recruit"], [class*="job"]');
    return items.length;
  });
  console.log('\n페이지에서 발견된 공고 관련 요소 수:', jobCount);

  // 실제 공고 제목 추출 시도
  const titles = await page.evaluate(() => {
    const selectors = ['.recruit_tit', '.job_tit', '.title', 'h3', 'h4'];
    for (const sel of selectors) {
      const els = document.querySelectorAll(sel);
      if (els.length > 2) {
        return { selector: sel, titles: Array.from(els).slice(0, 5).map(e => e.innerText.trim()) };
      }
    }
    return null;
  });
  if (titles) {
    console.log('\n공고 제목 샘플 (selector:', titles.selector + '):');
    titles.titles.forEach(t => console.log(' -', t));
  }

  await browser.close();
})();
