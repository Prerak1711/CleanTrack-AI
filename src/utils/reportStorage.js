import { fetchReportsApi, createReportApi, updateReportApi } from "../services/api";
import {
    fetchReportsFromFirestore,
    saveReportToFirestore,
    updateReportInFirestore,
} from "../services/firestoreService";
import { getStoredSession } from "./auth";

const STORAGE_KEY = "cleantrack_reports";

/**
 * Notify application components in real time when report storage changes
 */
function notifyStorageChange() {
    try {
        window.dispatchEvent(new Event("cleantrack_reports_updated"));
    } catch (err) {
        console.warn("Storage change dispatch warning:", err);
    }
}

/**
 * Generate a unique report ID
 * Example: CT-2026-A8F3B9
 */
export function generateReportId() {
    const year = new Date().getFullYear();

    const randomPart = Math.random()
        .toString(36)
        .substring(2, 8)
        .toUpperCase();

    return `CT-${year}-${randomPart}`;
}


/**
 * Check if a report is owned by a specific user / citizen
 * Supports checking by user object (currentUser) or string ID/email.
 *
 * @param {Object} report
 * @param {string|Object} userOrId
 * @returns {boolean}
 */
export function isReportOwner(report, userOrId) {
    if (!report || !userOrId) return false;

    const candidateIds = [];
    if (typeof userOrId === "object") {
        if (userOrId.id) candidateIds.push(String(userOrId.id));
        if (userOrId.uid && userOrId.uid !== userOrId.id) candidateIds.push(String(userOrId.uid));
        if (userOrId.email) candidateIds.push(String(userOrId.email).trim().toLowerCase());
    } else if (typeof userOrId === "string" && userOrId.trim()) {
        const trimmed = userOrId.trim();
        candidateIds.push(trimmed);
        if (trimmed.includes("@")) {
            candidateIds.push(trimmed.toLowerCase());
        }
    }

    if (candidateIds.length === 0) return false;

    const reportOwnerIds = [
        report.userId ? String(report.userId) : null,
        report.reporterId ? String(report.reporterId) : null,
        report.user_id ? String(report.user_id) : null,
        report.reporterEmail ? String(report.reporterEmail).trim().toLowerCase() : null,
    ].filter(Boolean);

    return candidateIds.some((cid) =>
        reportOwnerIds.some((roid) => roid === cid || roid.toLowerCase() === cid.toLowerCase())
    );
}

/**
 * Get reports belonging ONLY to a specific citizen
 * Returns empty array if no user / userOrId is provided.
 *
 * @param {string|Object} userOrId
 * @returns {Array}
 */
export function getUserReports(userOrId) {
    if (!userOrId) return [];
    const all = getAllReports();
    return all.filter((report) => isReportOwner(report, userOrId));
}

/**
 * Get all reports from local cache
 */
export function getAllReports() {
    try {
        const rawData = localStorage.getItem(STORAGE_KEY);

        if (!rawData) {
            return [];
        }

        const parsed = JSON.parse(rawData);

        return Array.isArray(parsed) ? parsed : [];

    } catch (error) {

        console.error(
            "Failed to read reports from localStorage:",
            error
        );

        return [];
    }
}


/**
 * Status hierarchy rank helper to ensure reports never regress in lifecycle:
 * Rank 1: reported / pending / review
 * Rank 2: collected (driver pickup completed)
 * Rank 3: verified (municipal clearance confirmed)
 */
export function getReportStatusRank(status, verificationStatus) {
    if (verificationStatus === "verified" || status === "verified") return 3;
    if (status === "collected") return 2;
    return 1;
}

/**
 * Asynchronously fetch all reports from shared backend database
 * and sync local cache safely without overwriting verified reports with stale data.
 */
export async function asyncFetchAllReports() {
    try {
        let remoteReports = null;
        try {
            const session = getStoredSession();
            const fsReports = await fetchReportsFromFirestore(session?.role || null);
            if (Array.isArray(fsReports)) {
                remoteReports = fsReports;
            }
        } catch (fsErr) {
            console.warn("Firestore reports fetch fallback:", fsErr?.message || fsErr);
        }

        if (!Array.isArray(remoteReports)) {
            remoteReports = await fetchReportsApi();
        }

        if (Array.isArray(remoteReports)) {
            const localReports = getAllReports();
            const localMap = new Map(localReports.map((r) => [r.id, r]));
            const merged = [];

            // Process remote reports, preserving local higher-rank statuses (e.g. verified or collected)
            for (const remote of remoteReports) {
                if (!remote || !remote.id) continue;
                const local = localMap.get(remote.id);

                if (local) {
                    const localRank = getReportStatusRank(local.status, local.verificationStatus);
                    const remoteRank = getReportStatusRank(remote.status, remote.verificationStatus);

                    if (localRank > remoteRank) {
                        // Local has more advanced status (e.g. locally verified)
                        const preservedReport = {
                            ...remote,
                            status: local.status,
                            verificationStatus: local.verificationStatus,
                            verifiedAt: local.verifiedAt || remote.verifiedAt || new Date().toISOString(),
                            collectedAt: local.collectedAt || remote.collectedAt,
                            pointsAwarded: local.pointsAwarded ?? remote.pointsAwarded ?? true,
                            cleanPoints: local.cleanPoints ?? remote.cleanPoints ?? 10,
                            userRole: local.userRole || "admin",
                        };
                        merged.push(preservedReport);

                        // Push to backend asynchronously to repair remote state
                        updateReportApi(local.id, {
                            status: local.status,
                            verificationStatus: local.verificationStatus,
                            verifiedAt: preservedReport.verifiedAt,
                            collectedAt: preservedReport.collectedAt,
                            pointsAwarded: preservedReport.pointsAwarded,
                            cleanPoints: preservedReport.cleanPoints,
                            userRole: "admin",
                        }).catch(() => {});
                    } else {
                        merged.push(remote);
                    }
                } else {
                    merged.push(remote);
                }
            }

            // Preserve locally created reports if created within the last 15 minutes and not yet returned by backend
            const remoteMap = new Map(remoteReports.map((r) => [r.id, r]));
            for (const local of localReports) {
                if (local && local.id && !remoteMap.has(local.id)) {
                    const ageMs = Date.now() - new Date(local.createdAt || 0).getTime();
                    if (ageMs < 15 * 60 * 1000) {
                        merged.push(local);
                    }
                }
            }

            try {
                const nextJson = JSON.stringify(merged);
                const prevJson = localStorage.getItem(STORAGE_KEY);
                if (prevJson !== nextJson) {
                    localStorage.setItem(STORAGE_KEY, nextJson);
                    notifyStorageChange();
                }
            } catch (err) {
                console.warn("Failed to cache remote reports locally:", err);
            }
            return merged;
        }
    } catch (err) {
        console.warn("Async fetch reports error:", err);
    }

    return getAllReports();
}


/**
 * Get one report by ID
 */
export function getReportById(id) {

    if (!id) {
        return null;
    }

    const reports = getAllReports();

    return (
        reports.find(
            (report) => report.id === id
        ) || null
    );
}


/**
 * Save a new AI-generated waste report
 *
 * IMPORTANT BUSINESS RULE:
 * Severity comes from AI. The citizen does NOT select it.
 * Newly created citizen reports start with verificationStatus = "pending".
 * They MUST be collected and verified through municipal workflow before score recovers.
 */
export function saveReport(data) {

    if (!data.image) {
        throw new Error(
            "Report image is required."
        );
    }


    if (
        !data.location ||
        typeof data.location.latitude !== "number" ||
        typeof data.location.longitude !== "number"
    ) {

        throw new Error(
            "Valid location coordinates are required."
        );
    }


    const reportId = generateReportId();
    const createdAt = new Date().toISOString();


    const newReport = {
        id: reportId,
        createdAt: createdAt,
        image: data.image,
        imageName: data.imageName || "waste_photo.jpg",

        location: {
            latitude: Number(data.location.latitude),
            longitude: Number(data.location.longitude),
            accuracy: typeof data.location.accuracy === "number"
                ? data.location.accuracy
                : (data.location.accuracy || null),
        },

        category: data.category || "Unknown",
        confidence: typeof data.confidence === "number"
            ? data.confidence
            : (typeof data.aiResult?.confidence === "number" ? data.aiResult.confidence : 0),
        objectCount: typeof data.objectCount === "number"
            ? data.objectCount
            : (typeof data.detectionCount === "number" ? data.detectionCount : 0),
        detections: Array.isArray(data.detections) ? data.detections : [],

        severity: data.severity || "Low",
        severityScore: typeof data.severityScore === "number" ? data.severityScore : 0,
        severityReason: data.severityReason || data.reason || "AI-generated severity assessment.",

        description: data.description ? data.description.trim() : "",

        // TWO-STAGE AI VERIFICATION METADATA
        sceneType: data.sceneType || null,
        sceneConfidence: typeof data.sceneConfidence === "number" ? data.sceneConfidence : null,
        yoloConfidence: typeof data.yoloConfidence === "number" ? data.yoloConfidence : null,
        verificationSource: data.verificationSource || "Dual-Engine AI",
        wasteCategories: Array.isArray(data.wasteCategories) ? data.wasteCategories : [],
        verified: typeof data.verified === "boolean" ? data.verified : true,

        // USER IDENTITY & MUNICIPAL WORKFLOW STATUS
        userId: data.userId || data.reporterId || "citizen-001",
        reporterName: data.reporterName || data.userName || "Citizen User",
        reporterEmail: data.reporterEmail || null,
        verificationStatus: data.verificationStatus || "pending",
        status: "reported",

        cleanPoints: 0,
        pointsAwarded: false,
    };


    const existingReports = getAllReports();
    const updatedReports = [newReport, ...existingReports];

    try {
        localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify(updatedReports)
        );
    } catch (error) {
        console.error("Failed to save report to localStorage:", error);
        if (error.name === "QuotaExceededError" || error.code === 22) {
            try {
                // Prune old heavy base64 images from older verified reports to free storage quota
                const prunedReports = updatedReports.map((rep, idx) => {
                    if (idx > 5 && (rep.verificationStatus === "verified" || rep.status === "verified")) {
                        return { ...rep, image: null };
                    }
                    return rep;
                });
                localStorage.setItem(STORAGE_KEY, JSON.stringify(prunedReports));
            } catch (pruneErr) {
                console.error("Pruned save error:", pruneErr);
                throw new Error("Local storage memory limit exceeded. Please clear browser storage.");
            }
        } else {
            throw new Error("Could not save waste report.");
        }
    }

    notifyStorageChange();

    // Asynchronously sync to provisioned Firestore database
    saveReportToFirestore(newReport).catch((err) => {
        console.warn("Firestore report sync warning:", err?.message || err);
    });

    // Asynchronously dispatch to shared backend database (Render / FastAPI)
    createReportApi(newReport).then((remoteRes) => {
        if (remoteRes && remoteRes.id) {
            console.log("Report successfully synced with shared backend DB:", remoteRes.id);
        }
    }).catch((err) => {
        console.warn("Backend report sync warning:", err);
    });

    return newReport;
}


/**
 * Internal helper: update a report in localStorage cache only (no network request).
 */
function updateReportLocalOnly(reportId, updates) {
    if (!reportId) {
        return null;
    }

    const reports = getAllReports();
    const index = reports.findIndex((report) => report.id === reportId);

    if (index === -1) {
        return null;
    }

    const updatedReport = {
        ...reports[index],
        ...updates,
    };

    reports[index] = updatedReport;

    try {
        localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify(reports)
        );
    } catch (error) {
        console.error("Failed to update report:", error);
        throw new Error("Could not update report.");
    }

    notifyStorageChange();
    return updatedReport;
}


/**
 * Update an existing report
 */
export function updateReport(reportId, updates) {
    const updatedReport = updateReportLocalOnly(reportId, updates);
    if (!updatedReport) {
        return null;
    }

    // Asynchronously update shared backend DB
    updateReportApi(reportId, updates).then((remoteRes) => {
        if (remoteRes) {
            console.log("Report updated on shared backend DB:", reportId);
        }
    }).catch((err) => {
        console.warn("Backend report update warning:", err);
    });

    return updatedReport;
}


/**
 * Mark a report as collected (Driver collection)
 * RULE: Driver collection alone does NOT award CleanPoints.
 */
export function markReportCollected(reportId, driverId = null) {
    const updates = {
        status: "collected",
        collectedAt: new Date().toISOString(),
    };
    if (driverId) {
        updates.assignedDriverId = driverId;
    }
    return updateReport(reportId, updates);
}

/**
 * Authoritatively mark a report as collected (Driver collection)
 * Updates local cache once and awaits a single backend PATCH /reports/:id update.
 */
export async function asyncMarkReportCollected(reportId, driverId = null) {
    const collectedAt = new Date().toISOString();
    const updates = {
        status: "collected",
        collectedAt,
    };
    if (driverId) {
        updates.assignedDriverId = driverId;
    }

    // Optimistic local update without firing a duplicate background PATCH
    const updated = updateReportLocalOnly(reportId, updates);

    // Sync with Firestore first
    try {
        await updateReportInFirestore(reportId, updates);
    } catch (fsErr) {
        console.warn("[COLLECT DEBUG] Firestore update warning:", fsErr?.message || fsErr);
    }

    // Authoritative backend update
    try {
        const remoteRes = await updateReportApi(reportId, updates);
        if (remoteRes) {
            console.log("[COLLECT DEBUG] Report marked collected on backend:", reportId);
        }
        return remoteRes || updated || true;
    } catch (err) {
        console.warn("[COLLECT DEBUG] asyncMarkReportCollected backend warning:", err);
        return updated || true;
    }
}


/**
 * Officially Verify a report (Municipal / Admin verification)
 * BUSINESS RULE: ONLY municipal / admin verification awards +10 CleanPoints.
 * ANTI-DUPLICATION: pointsAwarded flag prevents double awarding.
 */
export function verifyReport(reportId, verificationStatus = "verified", userRole = "admin") {
    const existing = getReportById(reportId);
    if (!existing) return null;

    const isVerified = verificationStatus === "verified";

    return updateReport(
        reportId,
        {
            verificationStatus: verificationStatus,
            status: isVerified ? "verified" : (existing.status === "collected" ? "collected" : "reported"),
            verifiedAt: isVerified ? (existing.verifiedAt || new Date().toISOString()) : null,
            pointsAwarded: isVerified,
            cleanPoints: isVerified ? 10 : 0,
            userRole: userRole || "admin",
        }
    );
}

/**
 * Authoritatively Verify a report (Municipal / Admin verification)
 * Updates local cache immediately and awaits a single backend API PATCH.
 */
export async function asyncVerifyReport(reportId, verificationStatus = "verified", userRole = "admin") {
    const existing = getReportById(reportId);
    if (!existing) return null;

    const isVerified = verificationStatus === "verified";
    const updates = {
        verificationStatus: verificationStatus,
        status: isVerified ? "verified" : (existing.status === "collected" ? "collected" : "reported"),
        verifiedAt: isVerified ? (existing.verifiedAt || new Date().toISOString()) : null,
        pointsAwarded: isVerified,
        cleanPoints: isVerified ? 10 : 0,
        userRole: userRole || "admin",
    };

    // Optimistic local update without firing a duplicate background PATCH
    const updated = updateReportLocalOnly(reportId, updates);

    // Sync with Firestore first
    try {
        await updateReportInFirestore(reportId, updates);
    } catch (fsErr) {
        console.warn("[VERIFY DEBUG] Firestore verify warning:", fsErr?.message || fsErr);
    }

    // Authoritative backend update
    try {
        const remoteRes = await updateReportApi(reportId, updates);
        if (remoteRes) {
            console.log("[VERIFY DEBUG] Report verified on backend:", reportId);
        }
        return remoteRes || updated;
    } catch (err) {
        console.warn("[VERIFY DEBUG] asyncVerifyReport backend warning:", err);
        return updated;
    }
}

/**
 * Bulk verify multiple reports authoritatively
 */
export async function asyncVerifyAllReports(reportIds = [], userRole = "admin") {
    if (!Array.isArray(reportIds) || reportIds.length === 0) return [];
    const results = [];
    for (const id of reportIds) {
        try {
            const res = await asyncVerifyReport(id, "verified", userRole);
            results.push(res);
        } catch (err) {
            console.warn(`Failed to verify report ${id}:`, err);
        }
    }
    return results;
}


/**
 * Delete one report
 */
export function deleteReport(reportId) {
    const reports = getAllReports();
    const updatedReports = reports.filter((report) => report.id !== reportId);

    try {
        localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify(updatedReports)
        );
    } catch (error) {
        console.error("Failed to delete report:", error);
        throw new Error("Could not delete report.");
    }

    notifyStorageChange();
    return true;
}


/**
 * Clear all reports (Useful during testing/dev)
 */
export function clearAllReports() {
    try {
        localStorage.removeItem(STORAGE_KEY);
    } catch (error) {
        console.error("Failed to clear reports:", error);
    }
    notifyStorageChange();
}