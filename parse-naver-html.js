const fs = require('fs');
const cheerio = require('./node_modules/cheerio');

const html = fs.readFileSync('naver-response-sample.html', 'utf-8');
const $ = cheerio.load(html);

console.log('=== 전체 a 태그 수:', $('a').length);
console.log('=== 이미지 수:', $('img').length);

// 모든 클래스명 수집
const classes = new Set();
$('*').each((_, el) => {
  const cls = $(el).attr('class');
  if (cls) cls.split(' ').forEach(c => c && classes.add(c));
});
console.log('\n=== 사용된 CSS 클래스 목록 (처음 50개):');
Array.from(classes).slice(0, 50).forEach(c => console.log(' ', c));

// a 태그 href 추출
console.log('\n=== 모든 링크:');
$('a').each((_, el) => {
  const href = $(el).attr('href');
  const text = $(el).text().trim();
  if (href && text) console.log(`  [${text.substring(0, 40)}] -> ${href.substring(0, 80)}`);
});

// li, article, div 구조에서 반복 패턴 찾기
console.log('\n=== 직접 자식이 3개 이상인 컨테이너:');
$('ul, ol').each((_, el) => {
  const childCount = $(el).children('li').length;
  if (childCount >= 3) {
    console.log(`  ${el.tagName}.${$(el).attr('class') || ''}: li ${childCount}개`);
    $(el).children('li').first().find('*').each((_, child) => {
      const text = $(child).text().trim().substring(0, 60);
      if (text) console.log(`    <${child.tagName}> ${text}`);
    });
  }
});
