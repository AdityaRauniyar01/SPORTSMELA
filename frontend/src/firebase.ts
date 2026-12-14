import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";

export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "AIzaSyDq6K_WWSafTZq2hojJnxYalPcHMLL56sk",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "sportsmela-3d7e5.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "sportsmela-3d7e5",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "sportsmela-3d7e5.firebasestorage.app",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "831001608678",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "1:831001608678:web:4ccd51f7f6bce84dc95627",
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || "G-8ZSSK3E6NS",
};

export const firebaseApp = initializeApp(firebaseConfig);
export const auth = getAuth(firebaseApp);
export const googleProvider = new GoogleAuthProvider();
export const firestoreDb = getFirestore(firebaseApp);
export const firebaseStorage = getStorage(firebaseApp);
