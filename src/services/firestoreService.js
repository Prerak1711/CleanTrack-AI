import {
    collection,
    doc,
    getDoc,
    getDocs,
    limit,
    orderBy,
    query,
    serverTimestamp,
    setDoc,
    updateDoc,
    where,
} from "firebase/firestore";
import { auth, db, handleFirestoreError, OperationType } from "./firebase";
import { BOOTSTRAPPED_ADMIN_EMAIL, TRUSTED_STAFF_ROLES } from "../utils/auth";

function sanitizeId(value, fallback = "item") {
    const cleaned = String(value || "")
        .trim()
        .replace(/[^a-zA-Z0-9_-]/g, "_")
        .slice(0, 128);
    return cleaned || fallback;
}

function clampString(value, maxLen, fallback = "") {
    const str = String(value ?? "").trim();
    if (!str) return fallback;
    return str.slice(0, maxLen);
}

function timestampToIso(value) {
    if (!value) return null;
    if (typeof value === "string") return value;
    if (typeof value?.toDate === "function") {
        return value.toDate().toISOString();
    }
    if (typeof value?.seconds === "number") {
        return new Date(value.seconds * 1000).toISOString();
    }
    return null;
}

function normalizeSeverity(severity) {
    if (severity === "High" || severity === "Medium" || severity === "Low") {
        return severity;
    }
    return "Low";
}

function firestoreDocToReport(docSnap) {
    const data = docSnap.data();
    return {
        id: data.id || docSnap.id,
        createdAt: timestampToIso(data.createdAt) || new Date().toISOString(),
        updatedAt: timestampToIso(data.updatedAt) || null,
        image: null,
        imageName: "waste_photo.jpg",
        location: {
            latitude: Number(data.latitude ?? 0),
            longitude: Number(data.longitude ?? 0),
            accuracy: null,
        },
        category: data.category || "Mixed Municipal Waste",
        confidence: Number(data.confidence ?? 0),
        objectCount: Number(data.objectCount ?? 0),
        detections: [],
        severity: normalizeSeverity(data.severity),
        severityReason: data.severityReason || "AI-generated severity assessment.",
        description: data.description || "",
        userId: data.userId || "",
        reporterName: data.reporterName || "Citizen User",
        verificationStatus: data.verificationStatus || "pending",
        status: data.status || "reported",
        cleanPoints: Number(data.cleanPoints ?? 0),
        pointsAwarded: Boolean(data.pointsAwarded ?? false),
        assignedDriverId: data.assignedDriverId || null,
        collectedAt: timestampToIso(data.collectedAt),
        verifiedAt: timestampToIso(data.verifiedAt),
    };
}

function firestoreDocToDriver(docSnap) {
    const data = docSnap.data();
    const updatedAt = timestampToIso(data.updatedAt) || new Date().toISOString();
    return {
        driverId: data.driverId || docSnap.id,
        driverName: data.driverName || "Municipal Staff",
        latitude: Number(data.latitude ?? 0),
        longitude: Number(data.longitude ?? 0),
        isOnline: Boolean(data.isOnline),
        status: data.status || (data.isOnline ? "Online" : "Offline"),
        lastSeen: updatedAt,
        updatedAt,
    };
}

/**
 * Fetch or create the authenticated user's profile document in Firestore.
 * Returns the resolved trusted role ("citizen" | "municipal" | "admin").
 */
export async function syncUserProfileInFirestore(firebaseUser, preferredRole = null) {
    if (!firebaseUser?.uid || !firebaseUser?.emailVerified) {
        return preferredRole || "citizen";
    }

    const uid = sanitizeId(firebaseUser.uid, "user");
    const email = String(firebaseUser.email || "").trim().toLowerCase();
    const displayName = clampString(
        firebaseUser.displayName || email.split("@")[0] || "CleanTrack User",
        120,
        "CleanTrack User"
    );
    const isBootstrappedAdmin = email === BOOTSTRAPPED_ADMIN_EMAIL;

    try {
        const userRef = doc(db, "users", uid);
        const snap = await getDoc(userRef);

        if (snap.exists()) {
            const existingRole = snap.data()?.role || "citizen";
            if (isBootstrappedAdmin && preferredRole && ["citizen", "municipal", "admin"].includes(preferredRole)) {
                return preferredRole;
            }
            return existingRole;
        }

        const initialRole = isBootstrappedAdmin
            ? (preferredRole && ["citizen", "municipal", "admin"].includes(preferredRole) ? preferredRole : "admin")
            : "citizen";

        await setDoc(userRef, {
            uid,
            displayName,
            role: initialRole,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
        });

        if (isBootstrappedAdmin && preferredRole) {
            return preferredRole;
        }
        return TRUSTED_STAFF_ROLES[email] || initialRole;
    } catch (error) {
        console.warn("Firestore user profile sync notice:", error?.message || error);
        if (isBootstrappedAdmin && preferredRole) return preferredRole;
        return TRUSTED_STAFF_ROLES[email] || "citizen";
    }
}

/**
 * Fetch reports from Firestore scoped strictly by role and auth state.
 */
export async function fetchReportsFromFirestore(roleHint = null) {
    const user = auth.currentUser;
    if (!user?.uid || !user?.emailVerified) return null;

    const uid = sanitizeId(user.uid, "user");
    const email = String(user.email || "").trim().toLowerCase();
    const isStaff =
        roleHint === "admin" ||
        roleHint === "municipal" ||
        email === BOOTSTRAPPED_ADMIN_EMAIL ||
        TRUSTED_STAFF_ROLES[email] === "admin" ||
        TRUSTED_STAFF_ROLES[email] === "municipal";

    const path = "reports";
    try {
        const reportsRef = collection(db, path);
        const q = isStaff
            ? query(reportsRef, orderBy("createdAt", "desc"), limit(50))
            : query(reportsRef, where("userId", "==", uid), limit(50));

        const snapshot = await getDocs(q);
        const list = snapshot.docs.map(firestoreDocToReport);
        list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        return list;
    } catch (error) {
        handleFirestoreError(error, OperationType.LIST, path);
    }
}

/**
 * Persist a newly created citizen report to Firestore (adhering strictly to WasteReport blueprint).
 */
export async function saveReportToFirestore(report) {
    const user = auth.currentUser;
    if (!user?.uid || !user?.emailVerified || !report) return null;

    const reportId = sanitizeId(report.id, `CT_${Date.now()}`);
    const uid = sanitizeId(user.uid, "user");
    const path = `reports/${reportId}`;

    const lat = Number(report.location?.latitude ?? report.latitude ?? 0);
    const lng = Number(report.location?.longitude ?? report.longitude ?? 0);
    const confidence = Math.min(1, Math.max(0, Number(report.confidence ?? 0) || 0));
    const objectCount = Math.min(1000, Math.max(0, Number(report.objectCount ?? 0) || 0));

    const payload = {
        id: reportId,
        userId: uid,
        reporterName: clampString(
            report.reporterName || user.displayName || user.email || "Citizen User",
            120,
            "Citizen User"
        ),
        category: clampString(report.category || "Mixed Municipal Waste", 100, "Mixed Municipal Waste"),
        severity: normalizeSeverity(report.severity),
        severityReason: clampString(report.severityReason || "AI-generated severity assessment.", 500),
        description: clampString(report.description || "", 1000),
        confidence,
        objectCount,
        latitude: Math.min(90, Math.max(-90, Number.isFinite(lat) ? lat : 0)),
        longitude: Math.min(180, Math.max(-180, Number.isFinite(lng) ? lng : 0)),
        status: "reported",
        verificationStatus: "pending",
        cleanPoints: 0,
        pointsAwarded: false,
        assignedDriverId: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        collectedAt: null,
        verifiedAt: null,
    };

    try {
        await setDoc(doc(db, "reports", reportId), payload);
        return { ...report, id: reportId, userId: uid };
    } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
    }
}

/**
 * Update report collection/verification state in Firestore.
 */
export async function updateReportInFirestore(reportId, updates) {
    const user = auth.currentUser;
    if (!user?.uid || !user?.emailVerified || !reportId) return null;

    const safeId = sanitizeId(reportId);
    const path = `reports/${safeId}`;
    const reportRef = doc(db, "reports", safeId);

    const payload = {
        updatedAt: serverTimestamp(),
    };

    if (updates.status === "collected" && updates.verificationStatus !== "verified") {
        payload.status = "collected";
        payload.collectedAt = serverTimestamp();
        payload.assignedDriverId = sanitizeId(updates.assignedDriverId || user.uid, "driver");
    } else if (updates.verificationStatus === "verified" || updates.status === "verified") {
        payload.status = "verified";
        payload.verificationStatus = "verified";
        payload.cleanPoints = 10;
        payload.pointsAwarded = true;
        payload.verifiedAt = serverTimestamp();
    } else {
        if (updates.status) payload.status = updates.status;
        if (updates.verificationStatus) payload.verificationStatus = updates.verificationStatus;
        if (typeof updates.cleanPoints === "number") payload.cleanPoints = updates.cleanPoints;
        if (typeof updates.pointsAwarded === "boolean") payload.pointsAwarded = updates.pointsAwarded;
    }

    try {
        const snap = await getDoc(reportRef);
        if (!snap.exists()) {
            return null;
        }
        await updateDoc(reportRef, payload);
        return { id: safeId, ...updates };
    } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
    }
}

/**
 * Write municipal driver's live GPS heartbeat to Firestore.
 */
export async function updateDriverLocationInFirestore(driverId, locationData) {
    const user = auth.currentUser;
    if (!user?.uid || !user?.emailVerified) return null;

    const safeDriverId = sanitizeId(user.uid, "driver");
    const lat = Number(locationData?.latitude);
    const lng = Number(locationData?.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

    const path = `driver_locations/${safeDriverId}`;
    const payload = {
        driverId: safeDriverId,
        driverName: clampString(
            locationData?.driverName || user.displayName || user.email || "Municipal Staff",
            120,
            "Municipal Staff"
        ),
        latitude: Math.min(90, Math.max(-90, lat)),
        longitude: Math.min(180, Math.max(-180, lng)),
        isOnline: locationData?.isOnline !== false,
        status: locationData?.isOnline === false ? "Offline" : "Online",
        updatedAt: serverTimestamp(),
    };

    try {
        await setDoc(doc(db, "driver_locations", safeDriverId), payload);
        return {
            ...payload,
            updatedAt: new Date().toISOString(),
            lastSeen: new Date().toISOString(),
        };
    } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
    }
}

/**
 * Fetch active drivers from Firestore (for Municipal/Admin fleet monitoring).
 */
export async function fetchActiveDriversFromFirestore() {
    const user = auth.currentUser;
    if (!user?.uid || !user?.emailVerified) return null;

    const path = "driver_locations";
    try {
        const q = query(collection(db, path), limit(50));
        const snapshot = await getDocs(q);
        return snapshot.docs.map(firestoreDocToDriver);
    } catch (error) {
        handleFirestoreError(error, OperationType.LIST, path);
    }
}

/**
 * Mark authenticated driver offline in Firestore.
 */
export async function setDriverOfflineInFirestore() {
    const user = auth.currentUser;
    if (!user?.uid || !user?.emailVerified) return null;

    const safeDriverId = sanitizeId(user.uid, "driver");
    const path = `driver_locations/${safeDriverId}`;
    try {
        const ref = doc(db, "driver_locations", safeDriverId);
        const snap = await getDoc(ref);
        if (!snap.exists()) return null;
        await updateDoc(ref, {
            isOnline: false,
            status: "Offline",
            updatedAt: serverTimestamp(),
        });
        return true;
    } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
    }
}
