const { chromium } = require('playwright');
const cheerio = require('./node_modules/cheerio');

// 네이버 채용 API: JSON 응답 안에 HTML이 포함된 구조
const buildNaverUrl = (query, start = 1) =>
  `https://s.search.naver.com/p/c/career/search.naver?` +
  `api_type=1` +
  `&query=${encodeURIComponent(query + ' 채용공고')}` +
  `&so=relevance.desc` +
  `&start=${start}` +
  `&where=pc_bridge_list` +
  `&location=` +
  `&job=` +
  `&employment=` +
  `&career=`;

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0',
  });
  const page = await context.newPage();

  // API 응답 가로채기
  let apiResponse = null;
  page.on('response', async res => {
    if (res.url().includes('/p/c/career/search.naver') && res.url().includes('api_type=1')) {
      try {
        apiResponse = await res.json();
        console.log('API 응답 구조 키:', Object.keys(apiResponse));
        console.log('collection 수:', apiResponse.collection?.length);
      } catch {}
    }
  });

  await page.goto(
    'https://s.search.naver.com/p/career/47/search.naver?query=프론트엔드+채용공고&so=relevance.desc&where=pc_bridge_list',
    { waitUntil: 'networkidle', timeout: 20000 }
  ).catch(() => {});

  await page.waitForTimeout(2000);

  if (apiResponse?.collection?.[0]?.html) {
    const html = apiResponse.collection[0].html;
    console.log('\nHTML 크기:', html.length, '바이트');

    // Cheerio로 공고 파싱
    const $ = cheerio.load(html);

    // 셀렉터 탐색
    const selectors = [
      '.recruit_item', '.job_item', '.lst_item',
      '[class*="recruit"]', '[class*="job"]', 'li', 'article'
    ];

    for (const sel of selectors) {
      const count = $(sel).length;
      if (count > 0 && count < 50) {
        console.log(`\n셀렉터 "${sel}": ${count}개 발견`);
        // 첫 번째 요소의 텍스트/구조 출력
        const first = $(sel).first();
        console.log('첫 항목 텍스트:', first.text().substring(0, 200).trim());
        console.log('첫 항목 HTML:', first.html()?.substring(0, 300));
        break;
      }
    }

    // 링크 추출 시도
    const links = [];
    $('a[href*="saramin"], a[href*="wanted"], a[href*="jobkorea"], a[href*="incruit"], a[href*="catch"], a[href*="rocketpunch"]').each((_, el) => {
      links.push({ text: $(el).text().trim(), href: $(el).attr('href') });
    });
    if (links.length > 0) {
      console.log('\n외부 사이트 링크:');
      links.slice(0, 5).forEach(l => console.log(' -', l.text, '|', l.href?.substring(0, 80)));
    }

    // 전체 HTML 저장 (분석용)
    require('fs').writeFileSync('naver-response-sample.html', html);
    console.log('\nnaver-response-sample.html 저장됨 (전체 분석용)');
  }

  await browser.close();
})();
