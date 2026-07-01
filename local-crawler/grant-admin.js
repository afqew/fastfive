const { initializeApp, cert } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore } = require('firebase-admin/firestore');
const serviceAccount = require('./serviceAccountKey.json');

initializeApp({
  credential: cert(serviceAccount),
  projectId: 'gujik-944ad',
});

const db = getFirestore();

async function main() {
  const uidArg = process.argv.find(arg => arg.startsWith('--uid='));
  const requestedUid = uidArg ? uidArg.slice('--uid='.length).trim() : '';
  const users = await getAuth().listUsers(1000);
  const target = requestedUid
    ? users.users.find(user => user.uid === requestedUid)
    : users.users.length === 1 ? users.users[0] : null;

  if (!target) {
    console.error('관리자로 지정할 UID를 찾지 못했어요. 사용자가 여러 명이면 --uid=... 를 붙여 실행해.');
    process.exit(1);
  }

  await db.collection('admin_users').doc(target.uid).set({
    uid: target.uid,
    role: 'owner',
    grantedAt: new Date().toISOString(),
  }, { merge: true });

  console.log(JSON.stringify({ ok: true, adminUsersGranted: 1 }));
}

main().catch(err => {
  console.error(err.message);
  process.exit(1);
});
