import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';

// Firebase 콘솔 → 프로젝트 설정 → 웹 앱 추가 후 여기에 붙여넣기
export const firebaseConfig = {
  apiKey: "AIzaSyDr7kYZeLMjUcMu3dX5a2lRtoEb_HIQJck",
  authDomain: "gujik-944ad.firebaseapp.com",
  projectId: "gujik-944ad",
  storageBucket: "gujik-944ad.firebasestorage.app",
  messagingSenderId: "529032162036",
  appId: "1:529032162036:web:af5197a1ab10f028bf0ca1",
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);
