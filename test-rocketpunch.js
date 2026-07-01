const axios = require('axios');

async function test() {
  const endpoints = [
    'https://api.rocketpunch.com/v1/jobs/search?keywords=프론트엔드&offset=0&limit=5',
    'https://www.rocketpunch.com/api/jobs/search?page=1&keywords=프론트엔드',
    'https://www.rocketpunch.com/api/jobs?page=1&search=프론트엔드',
  ];

  for (const url of endpoints) {
    try {
      const res = await axios.get(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          'Accept': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
          'Referer': 'https://www.rocketpunch.com/jobs',
        },
        timeout: 8000,
      });
      console.log(`✅ ${url}`);
      console.log('상태:', res.status);
      console.log('응답 키:', Object.keys(res.data));
      const str = JSON.stringify(res.data).substring(0, 300);
      console.log('미리보기:', str);
      console.log('---');
    } catch (e) {
      console.log(`❌ ${url} → ${e.response?.status || e.message}`);
    }
  }
}

test();
