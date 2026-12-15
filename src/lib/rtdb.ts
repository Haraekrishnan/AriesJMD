
import { checkStagingDatabase } from './staging-database';
import { initializeApp, getApps, getApp } from "firebase/app";
import { getDatabase } from "firebase/database";
import { getAuth } from "firebase/auth";
import { getStorage } from "firebase/storage";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

checkStagingDatabase(firebaseConfig.projectId, firebaseConfig.databaseURL);
// Initialize Firebase
const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
if (firebaseConfig.projectId === 'aries-jmd-staging-20261202' && app.options.projectId !== firebaseConfig.projectId) {
  throw new Error('Unexpected Firebase app in staging.');
}
checkStagingDatabase(firebaseConfig.projectId, app.options.databaseURL);
export const rtdb = getDatabase(app);
export const storage = getStorage(app);

export const auth = getAuth(app);
