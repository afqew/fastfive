/**
 * 저장한 공고의 원본 페이지를 긴 이미지로 캡처한다.
 * 사이트에서 공고를 저장하면 snapshot_requests에 요청이 쌓이고,
 * 이 스크립트가 하루에 한 번 모아서 Playwright로 페이지 전체 이미지를 저장한다.
 */

const path = require('path');
const { randomUUID } = require('crypto');
const { chromium } = require('playwright');
const { initializeApp, cert, getApps } = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const { getStorage } = require('firebase-admin/storage');
const serviceAccount = require('./serviceAccountKey.json');

const PROJECT_ID = 'gujik-944ad';
const STORAGE_BUCKET = 'gujik-944ad.firebasestorage.app';
const REQUESTS_COLLECTION = 'snapshot_requests';
const FAVORITES_COLLECTION = 'user_favorites';
const FILE_BLOBS_COLLECTION = 'file_blobs';
const CHUNK_SIZE = 600000;
const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
const MAX_REQUESTS_PER_RUN = 50;
const SNAPSHOT_STORAGE_PREFIX = 'page_snapshots';

if (getApps().length === 0) {
  initializeApp({
    credential: cert(serviceAccount),
    projectId: PROJECT_ID,
    storageBucket: STORAGE_BUCKET,
  });
}

const db = getFirestore();

main().catch(err => {
  console.error('스냅샷 작업 실패:', err);
  process.exit(1);
});

async function main() {
  const userScopedSnap = await loadQueuedUserScopedSnapshotRequests();
  const legacySnap = await db.collection(REQUESTS_COLLECTION)
    .where('status', '==', 'queued')
    .limit(MAX_REQUESTS_PER_RUN)
    .get()
    .catch(() => ({ docs: [] }));
  const docs = [...userScopedSnap.docs, ...legacySnap.docs].slice(0, MAX_REQUESTS_PER_RUN);

  if (docs.length === 0) {
    console.log('처리할 스냅샷 요청 없음');
    return;
  }

  const browser = await chromium.launch({ headless: true });
  try {
    for (const docSnap of docs) {
      await processRequest(browser, docSnap);
    }
  } finally {
    await browser.close();
  }
}

async function loadQueuedUserScopedSnapshotRequests() {
  try {
    return await db.collectionGroup(REQUESTS_COLLECTION)
      .where('status', '==', 'queued')
      .limit(MAX_REQUESTS_PER_RUN)
      .get();
  } catch (err) {
    if (err.code === 9 && String(err.details || err.message || '').includes('index')) {
      console.log('스냅샷 요청 인덱스가 아직 준비 중이야. 기존 큐만 확인할게.');
      return { docs: [] };
    }
    throw err;
  }
}

async function processRequest(browser, docSnap) {
  const request = docSnap.data() || {};
  const requestRef = docSnap.ref;
  const url = request.url;

  if (!url) {
    await markFailed(requestRef, request, '공고 URL이 없어요.');
    return;
  }

  console.log(`스냅샷 캡처 시작: ${request.title || url}`);
  await requestRef.set({
    status: 'processing',
    updatedAt: new Date().toISOString(),
    processedAt: FieldValue.serverTimestamp(),
  }, { merge: true });
  await updateFavoriteSnapshot(request, {
    status: 'processing',
    requestId: request.requestId || docSnap.id,
    updatedAt: new Date().toISOString(),
  });

  const page = await browser.newPage({
    viewport: { width: 1366, height: 900 },
    deviceScaleFactor: 1,
  });

  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
    await autoScroll(page);
    await page.evaluate(() => window.scrollTo(0, 0)).catch(() => {});
    await page.waitForTimeout(700);

    const buffer = await page.screenshot({
      fullPage: true,
      type: 'jpeg',
      quality: 72,
      animations: 'disabled',
    });

    if (buffer.length > MAX_IMAGE_BYTES) {
      throw new Error(`이미지가 너무 커요 (${Math.round(buffer.length / 1024 / 1024)}MB).`);
    }

    const blobId = `snapshot_${docSnap.id}_${Date.now()}`;
    const now = new Date().toISOString();
    const storedSnapshot = await saveBufferAsBlob({
      blobId,
      buffer,
      name: `${safeFileName(request.title || 'job-page')}.jpg`,
      type: 'image/jpeg',
      kind: 'job_page_snapshot',
      ownerKey: request.favoriteKey || '',
      ownerUid: request.ownerUid || '',
    });

    const pageSnapshot = {
      status: 'ready',
      requestId: request.requestId || docSnap.id,
      blobId,
      storage: storedSnapshot.storage,
      storagePath: storedSnapshot.storagePath || '',
      url: storedSnapshot.url || '',
      type: 'image/jpeg',
      size: buffer.length,
      capturedAt: now,
      updatedAt: now,
    };

    await requestRef.set({
      status: 'ready',
      blobId,
      storage: storedSnapshot.storage,
      storagePath: storedSnapshot.storagePath || '',
      url: storedSnapshot.url || '',
      size: buffer.length,
      updatedAt: now,
      completedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    await updateFavoriteSnapshot(request, pageSnapshot);

    console.log(`스냅샷 저장 완료: ${request.title || url}`);
  } catch (err) {
    await markFailed(requestRef, request, err.message || String(err));
  } finally {
    await page.close().catch(() => {});
  }
}

async function autoScroll(page) {
  await page.evaluate(async () => {
    await new Promise(resolve => {
      let total = 0;
      const distance = 900;
      const maxScroll = Math.max(document.body.scrollHeight, document.documentElement.scrollHeight, 0);
      const timer = setInterval(() => {
        window.scrollBy(0, distance);
        total += distance;
        if (total >= maxScroll) {
          clearInterval(timer);
          resolve();
        }
      }, 120);
    });
  }).catch(() => {});
}

async function saveBufferAsBlob({ blobId, buffer, name, type, kind, ownerKey, ownerUid }) {
  try {
    return await saveBufferToStorage({ blobId, buffer, name, type, kind, ownerKey, ownerUid });
  } catch (err) {
    if (!isRecoverableStorageError(err)) throw err;
    console.warn(`Storage 저장이 막혀 Firestore 임시 저장으로 전환: ${err.message || err}`);
    await saveBufferAsFirestoreBlob({ blobId, buffer, name, type, kind, ownerKey, ownerUid });
    return {
      storage: 'firestore_fallback',
      storagePath: '',
      url: '',
    };
  }
}

async function saveBufferToStorage({ blobId, buffer, name, type, kind, ownerKey, ownerUid }) {
  const now = new Date().toISOString();
  const token = randomUUID();
  const bucket = getStorage().bucket();
  const ownerFolder = safeFileName(ownerKey || 'unknown');
  const storagePath = ownerUid
    ? `users/${ownerUid}/${SNAPSHOT_STORAGE_PREFIX}/${ownerFolder}/${blobId}.jpg`
    : `${SNAPSHOT_STORAGE_PREFIX}/${ownerFolder}/${blobId}.jpg`;

  await bucket.file(storagePath).save(buffer, {
    resumable: false,
    metadata: {
      contentType: type,
      cacheControl: 'private, max-age=3600',
      metadata: {
        firebaseStorageDownloadTokens: token,
        blobId,
        name,
        kind,
        ownerKey,
        ownerUid: ownerUid || '',
        createdAt: now,
      },
    },
  });

  return {
    storage: 'firebase_storage',
    storagePath,
    url: `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(storagePath)}?alt=media&token=${token}`,
  };
}

async function saveBufferAsFirestoreBlob({ blobId, buffer, name, type, kind, ownerKey, ownerUid }) {
  const base64 = buffer.toString('base64');
  const chunks = [];
  for (let index = 0; index < base64.length; index += CHUNK_SIZE) {
    chunks.push(base64.slice(index, index + CHUNK_SIZE));
  }

  const now = new Date().toISOString();
  const blobRef = ownerUid
    ? db.collection('users').doc(ownerUid).collection(FILE_BLOBS_COLLECTION).doc(blobId)
    : db.collection(FILE_BLOBS_COLLECTION).doc(blobId);
  await blobRef.set({
    blobId,
    name,
    type,
    size: buffer.length,
    kind,
    ownerKey,
    ownerUid: ownerUid || '',
    chunkCount: chunks.length,
    createdAt: now,
    updatedAt: now,
  }, { merge: true });

  for (let index = 0; index < chunks.length; index += 1) {
    await blobRef
      .collection('chunks')
      .doc(String(index).padStart(4, '0'))
      .set({ index, data: chunks[index] });
  }
}

function isRecoverableStorageError(err) {
  const code = String(err?.code || '').toLowerCase();
  const message = String(err?.message || err || '').toLowerCase();
  return (
    code.includes('permission')
    || code.includes('forbidden')
    || message.includes('403')
    || message.includes('402')
    || message.includes('billing')
    || message.includes('permission')
    || message.includes('quota')
  );
}

async function updateFavoriteSnapshot(request, pageSnapshot) {
  const favoriteDocId = request.favoriteDocId || (request.favoriteKey ? getFavoriteDocId(request.favoriteKey) : '');
  if (!favoriteDocId) return;
  const favoriteRef = request.ownerUid
    ? db.collection('users').doc(request.ownerUid).collection(FAVORITES_COLLECTION).doc(favoriteDocId)
    : db.collection(FAVORITES_COLLECTION).doc(favoriteDocId);
  await favoriteRef.set({
    pageSnapshot,
    updatedAt: new Date().toISOString(),
    syncedAt: FieldValue.serverTimestamp(),
  }, { merge: true });
}

async function markFailed(requestRef, request, message) {
  const error = String(message || '캡처 실패').slice(0, 500);
  const now = new Date().toISOString();
  await requestRef.set({
    status: 'failed',
    error,
    updatedAt: now,
    failedAt: FieldValue.serverTimestamp(),
  }, { merge: true });
  await updateFavoriteSnapshot(request, {
    status: 'failed',
    requestId: request.requestId || requestRef.id,
    error,
    updatedAt: now,
  });
  console.error(`스냅샷 실패: ${error}`);
}

function getFavoriteDocId(favoriteKey) {
  const input = String(favoriteKey || 'favorite');
  let hashA = 5381;
  let hashB = 52711;

  for (let index = 0; index < input.length; index += 1) {
    const char = input.charCodeAt(index);
    hashA = ((hashA * 33) ^ char) >>> 0;
    hashB = ((hashB * 33) + char) >>> 0;
  }

  return `favorite_${hashA.toString(36)}_${hashB.toString(36)}`;
}

function safeFileName(value) {
  return String(value || 'job-page')
    .replace(/[^\p{L}\p{N}._-]+/gu, '_')
    .slice(0, 80);
}
