const axios = require('./node_modules/axios');

const url = 'https://s.search.naver.com/p/c/career/search.naver?' + new URLSearchParams({
  api_type: '1',
  query: '프론트엔드 채용공고',
  so: 'relevance.desc',
  start: '1',
  where: 'pc_bridge_list',
  location: '',
  job: '',
  employment: '',
  career: '',
}).toString();

axios.get(url, {
  headers: {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0',
    'Accept': 'application/json, text/javascript, */*',
    'Referer': 'https://s.search.naver.com/p/career/47/search.naver?query=프론트엔드+채용공고',
  },
  timeout: 10000,
}).then(res => {
  const data = res.data;
  console.log('성공! 상태:', res.status);
  console.log('키:', Object.keys(data));
  if (data.collection?.[0]?.html) {
    console.log('HTML 크기:', data.collection[0].html.length);
  }
}).catch(e => {
  console.log('실패:', e.response?.status, e.message);
});
