// ==========================================================================
// DETERMINISTIC CLEANLINESS SCORING ENGINE
// CleanTrack AI Waste Management System
// ==========================================================================

/**
 * Returns cleanliness level object based on score 0-100
 * @param {number} score
 * @returns {{ level: string, color: string, badgeBg: string, emoji: string }}
 */
export function getCleanlinessLevel(score) {
    const numScore = Math.max(0, Math.min(100, Math.round(score || 0)));

    if (numScore >= 90) {
        return {
            level: "Excellent",
            color: "#16a34a", // Green
            badgeBg: "#f0fdf4",
            emoji: "🟢",
        };
    } else if (numScore >= 75) {
        return {
            level: "Good",
            color: "#eab308", // Yellow
            badgeBg: "#fefce8",
            emoji: "🟡",
        };
    } else if (numScore >= 50) {
        return {
            level: "Needs Attention",
            color: "#d97706", // Amber / Orange
            badgeBg: "#fffbeb",
            emoji: "🟠",
        };
    } else {
        return {
            level: "Critical",
            color: "#dc2626", // Red
            badgeBg: "#fef2f2",
            emoji: "🔴",
        };
    }
}

/**
 * Calculate multi-factor Cleanliness Score for a set of area reports
 *
 * BUSINESS RULE:
 * Each sector has a baseline geographic index (baseScore), and real citizen reports/collections
 * dynamically adjust this score:
 * - Unresolved High Severity:   -10 pts
 * - Unresolved Medium Severity: -6 pts
 * - Unresolved Low Severity:    -3 pts
 * - Pending uncollected:       -4 pts
 * - Municipal Verified Bonus:   +5 pts / verified collection
 *
 * @param {Array} areaReports
 * @param {Object} zoneInfo
 * @returns {Object} score details
 */
export function calculateAreaCleanliness(areaReports = [], zoneInfo = null) {
    const baseScore = zoneInfo?.baseScore ?? 85;

    if (!Array.isArray(areaReports) || areaReports.length === 0) {
        return {
            score: baseScore,
            levelObj: getCleanlinessLevel(baseScore),
            totalReports: 0,
            verifiedCount: 0,
            collectedCount: 0,
            pendingCount: 0,
            highCount: 0,
            mediumCount: 0,
            lowCount: 0,
            collectionRate: 100,
            verificationRate: 100,
        };
    }

    const totalReports = areaReports.length;

    // Filter verified reports (ONLY municipal verified count towards score improvement!)
    const verifiedReports = areaReports.filter(
        (r) => r.verificationStatus === "verified" || r.status === "verified"
    );
    const verifiedCount = verifiedReports.length;

    const collectedCount = areaReports.filter(
        (r) => r.status === "collected" || r.status === "verified"
    ).length;

    const pendingCount = areaReports.filter(
        (r) => r.status !== "verified" && r.status !== "collected"
    ).length;

    const highCount = areaReports.filter((r) => r.severity === "High").length;
    const mediumCount = areaReports.filter((r) => r.severity === "Medium").length;
    const lowCount = areaReports.filter((r) => r.severity === "Low").length;

    // Rates
    const collectionRate = totalReports > 0 ? Math.round((collectedCount / totalReports) * 100) : 100;
    const verificationRate = totalReports > 0 ? Math.round((verifiedCount / totalReports) * 100) : 100;

    // Unresolved / Unverified penalties
    const unverifiedHigh = areaReports.filter(
        (r) => r.severity === "High" && r.verificationStatus !== "verified" && r.status !== "verified"
    ).length;
    const unverifiedMedium = areaReports.filter(
        (r) => r.severity === "Medium" && r.verificationStatus !== "verified" && r.status !== "verified"
    ).length;
    const unverifiedLow = areaReports.filter(
        (r) => r.severity === "Low" && r.verificationStatus !== "verified" && r.status !== "verified"
    ).length;

    // Dynamic penalty calculation
    const penaltyPoints = unverifiedHigh * 10 + unverifiedMedium * 6 + unverifiedLow * 3 + pendingCount * 4;
    const verifiedBonus = verifiedCount * 5;

    let computedScore = baseScore - penaltyPoints + verifiedBonus;
    computedScore = Math.max(35, Math.min(100, Math.round(computedScore)));

    return {
        score: computedScore,
        levelObj: getCleanlinessLevel(computedScore),
        totalReports,
        verifiedCount,
        collectedCount,
        pendingCount,
        highCount,
        mediumCount,
        lowCount,
        collectionRate,
        verificationRate,
    };
}
