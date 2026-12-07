import { initializeApp, getApps, getApp } from "firebase/app";
import {
    getAuth,
    setPersistence,
    browserLocalPersistence,
    GoogleAuthProvider,
    signInWithPopup,
    onAuthStateChanged,
    signOut,
} from "firebase/auth";
import {
    getFirestore,
    doc,
    getDocFromServer,
} from "firebase/firestore";
import firebaseConfig from "../../firebase-applet-config.json";

// Initialize Firebase App safely from provisioned firebase-applet-config.json
const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

// Initialize Firestore with the provisioned database ID
const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

// Initialize Firebase Auth
const auth = getAuth(app);

// Configure local persistence safely
if (typeof window !== "undefined") {
    setPersistence(auth, browserLocalPersistence).catch((err) => {
        console.warn("Firebase persistence notice:", err);
    });
}

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
    prompt: "select_account",
});

// Structured Firestore Error Types & Handler
export const OperationType = Object.freeze({
    CREATE: "create",
    UPDATE: "update",
    DELETE: "delete",
    LIST: "list",
    GET: "get",
    WRITE: "write",
});

export function handleFirestoreError(error, operationType, path) {
    const errInfo = {
        error: error instanceof Error ? error.message : String(error),
        authInfo: {
            userId: auth.currentUser?.uid ?? null,
            email: auth.currentUser?.email ?? null,
            emailVerified: auth.currentUser?.emailVerified ?? null,
            isAnonymous: auth.currentUser?.isAnonymous ?? null,
            tenantId: auth.currentUser?.tenantId ?? null,
            providerInfo:
                auth.currentUser?.providerData?.map((provider) => ({
                    providerId: provider.providerId,
                    email: provider.email,
                })) || [],
        },
        operationType,
        path,
    };
    console.error("Firestore Error: ", JSON.stringify(errInfo));
    throw new Error(JSON.stringify(errInfo));
}

// Validate Firestore connectivity on startup
async function testConnection() {
    try {
        await getDocFromServer(doc(db, "test", "connection"));
    } catch (error) {
        if (
            error instanceof Error &&
            error.message.includes("the client is offline")
        ) {
            console.error("Please check your Firebase configuration.");
        }
    }
}

if (typeof window !== "undefined") {
    testConnection();
}

export {
    app,
    db,
    auth,
    googleProvider,
    signInWithPopup,
    onAuthStateChanged,
    signOut,
};
