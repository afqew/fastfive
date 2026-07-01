const { initializeApp, cert } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const serviceAccount = require('./serviceAccountKey.json');
const { isActiveJob } = require('../functions/src/normalize');
const { rebuildDuplicateGroups } = require('../functions/src/grouping');

initializeApp({
  credential: cert(serviceAccount),
  projectId: 'gujik-944ad',
});

const db = getFirestore();

rebuildDuplicateGroups(db, { isActiveJob })
  .then(result => {
    console.log('dedup grouping complete', result);
    process.exit(0);
  })
  .catch(err => {
    console.error('dedup grouping failed', err);
    process.exit(1);
  });
