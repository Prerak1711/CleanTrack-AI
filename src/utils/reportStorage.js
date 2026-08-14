const STORAGE_KEY = "cleantrack_reports";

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
 * Get all reports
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
        },

        category: data.category || "Unknown",
        confidence: typeof data.confidence === "number" ? data.confidence : 0,
        objectCount: typeof data.objectCount === "number" ? data.objectCount : 0,
        detections: Array.isArray(data.detections) ? data.detections : [],

        severity: data.severity || "Low",
        severityReason: data.severityReason || "AI-generated severity assessment.",

        description: data.description ? data.description.trim() : "",

        // USER IDENTITY & MUNICIPAL WORKFLOW STATUS
        userId: data.userId || data.reporterId || "citizen-001",
        reporterName: data.reporterName || "Prerak (Citizen)",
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
        console.error("Failed to save report:", error);
        if (error.name === "QuotaExceededError" || error.code === 22) {
            throw new Error("Local storage memory limit exceeded. Please clear some storage space.");
        }
        throw new Error("Could not save waste report.");
    }

    return newReport;
}


/**
 * Update an existing report
 */
export function updateReport(reportId, updates) {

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

    return updatedReport;
}


/**
 * Mark a report as collected (Driver collection)
 * RULE: Driver collection alone does NOT award CleanPoints.
 */
export function markReportCollected(reportId) {
    return updateReport(
        reportId,
        {
            status: "collected",
            collectedAt: new Date().toISOString(),
        }
    );
}


/**
 * Officially Verify a report (Municipal / Admin verification)
 * BUSINESS RULE: ONLY municipal verification awards +10 CleanPoints.
 * ANTI-DUPLICATION: pointsAwarded flag prevents double awarding.
 */
export function verifyReport(reportId, verificationStatus = "verified") {
    const existing = getReportById(reportId);
    if (!existing) return null;

    const isVerified = verificationStatus === "verified";

    return updateReport(
        reportId,
        {
            verificationStatus: verificationStatus,
            status: isVerified ? "verified" : (existing.status === "collected" ? "collected" : "reported"),
            verifiedAt: isVerified ? new Date().toISOString() : null,
            pointsAwarded: isVerified,
            cleanPoints: isVerified ? 10 : 0,
        }
    );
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
}