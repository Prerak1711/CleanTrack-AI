import { initializeApp, getApps, getApp } from "firebase/app";
import {
    getAuth,
    initializeAuth,
    browserLocalPersistence,
    browserSessionPersistence,
    indexedDBLocalPersistence,
    GoogleAuthProvider,
    signInWithEmailAndPassword,
    createUserWithEmailAndPassword,
    signInWithPopup,
    signInWithRedirect,
    getRedirectResult,
    onAuthStateChanged,
    signOut,
    updateProfile,
} from "firebase/auth";

const firebaseConfig = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "AIzaSyDemoKeyForCleanTrackAI",
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "cleantrack-ai-demo.firebaseapp.com",
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "cleantrack-ai-demo",
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "cleantrack-ai-demo.appspot.com",
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "123456789012",
    appId: import.meta.env.VITE_FIREBASE_APP_ID || "1:123456789012:web:demo123456",
};

// Initialize Firebase App safely (preventing re-initialization during HMR or multi-tabs)
const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

// Initialize Firebase Auth with browserLocalPersistence prioritized to avoid IndexedDB "database is closing" error
let auth;
try {
    auth = initializeAuth(app, {
        persistence: [browserLocalPersistence, browserSessionPersistence, indexedDBLocalPersistence],
    });
} catch {
    auth = getAuth(app);
}

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
    prompt: "select_account",
});

export {
    app,
    auth,
    googleProvider,
    signInWithEmailAndPassword,
    createUserWithEmailAndPassword,
    signInWithPopup,
    signInWithRedirect,
    getRedirectResult,
    onAuthStateChanged,
    signOut,
    updateProfile,
};
