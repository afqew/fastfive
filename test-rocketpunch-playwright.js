const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0',
  });
  const page = await context.newPage();

  const captured = [];

  page.on('response', async res => {
    const url = res.url();
    if (url.includes('rocketpunch') && !url.match(/\.(png|jpg|css|woff|ico)/)) {
      try {
        const text = await res.text();
        const ct = res.headers()['content-type'] || '';
        captured.push({ url: url.substring(0, 120), status: res.status(), ct, size: text.length, preview: text.substring(0, 200) });
      } catch {}
    }
  });

  try {
    await page.goto('https://www.rocketpunch.com/jobs', { waitUntil: 'networkidle', timeout: 25000 });
  } catch {}

  await page.waitForTimeout(2000);

  console.log(`캡처된 응답 ${captured.length}개:`);
  captured.forEach(c => {
    console.log(`\n[${c.status}] ${c.url}`);
    console.log(`Content-Type: ${c.ct} | Size: ${c.size}`);
    if (c.ct.includes('json') || c.preview.startsWith('{') || c.preview.startsWith('[')) {
      console.log('JSON 미리보기:', c.preview);
    }
  });

  // 페이지에서 직접 공고 데이터 추출 시도
  const jobs = await page.evaluate(() => {
    const items = document.querySelectorAll('.company.item');
    return Array.from(items).slice(0, 3).map(el => ({
      title: el.querySelector('.header .title')?.innerText,
      company: el.querySelector('.company-name')?.innerText,
      html: el.innerHTML?.substring(0, 200),
    }));
  });

  console.log('\n\n페이지에서 추출한 공고:', JSON.stringify(jobs, null, 2));

  await browser.close();
})();
