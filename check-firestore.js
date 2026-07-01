/**
 * Firestore 공고 현황 확인 (firebase CLI ADC 사용)
 * 실행: node check-firestore.js
 */
const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');

initializeApp({ projectId: 'gujik-944ad' });
const db = getFirestore();

async function main() {
  const snap = await db.collection('jobs').orderBy('crawledAt', 'desc').limit(200).get();
  const jobs = snap.docs.map(d => d.data());

  const bySource = {};
  jobs.forEach(j => {
    bySource[j.source] = (bySource[j.source] || 0) + 1;
  });

  console.log(`\n총 공고 수 (최근 200개): ${jobs.length}`);
  console.log('\n출처별 현황:');
  Object.entries(bySource).sort((a, b) => b[1] - a[1]).forEach(([s, n]) => {
    console.log(`  ${s.padEnd(20)} ${n}개`);
  });

  console.log('\n최근 공고 5개:');
  jobs.slice(0, 5).forEach(j => {
    console.log(`  [${j.source}] ${j.company} - ${j.title}`);
  });

  process.exit(0);
}

main().catch(err => { console.error(err); process.exit(1); });
