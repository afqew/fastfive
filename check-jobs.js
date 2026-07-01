const admin = require('firebase-admin');
const serviceAccount = require('C:/Users/dbtlg/web/serviceAccountKey.json');

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  projectId: 'gujik-944ad',
});

const db = admin.firestore();

async function main() {
  const snap = await db.collection('jobs').orderBy('crawledAt', 'desc').limit(10).get();
  console.log(`저장된 공고: ${snap.size}개`);
  snap.docs.forEach(d => {
    const j = d.data();
    console.log(`[${j.source}] ${j.company} — ${j.title} | ${j.experience} | ${j.location}`);
  });

  const logSnap = await db.collection('crawl_logs').orderBy('timestamp', 'desc').limit(1).get();
  if (!logSnap.empty) {
    const log = logSnap.docs[0].data();
    console.log('\n크롤링 로그:', JSON.stringify(log, null, 2));
  }
  process.exit(0);
}

main().catch(e => { console.error(e.message); process.exit(1); });
