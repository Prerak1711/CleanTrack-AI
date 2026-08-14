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
 * A citizen report alone does NOT directly increase the cleanliness score.
 * Only municipal verification (verificationStatus === "verified" || status === "verified")
 * confirms waste removal and improves the public cleanliness score.
 *
 * Scoring Factors:
 * 1. Base Score = 100%
 * 2. Penalties for unverified / pending waste:
 *    - Unverified High Severity:   -16 pts
 *    - Unverified Medium Severity: -9 pts
 *    - Unverified Low Severity:    -4 pts
 *    - Uncollected Pending Backlog: -6 pts
 * 3. Municipal Verification Factor:
 *    - Verification Rate = Verified Reports / Total Reports
 *    - Boost Multiplier: BaseScore * (0.4 + 0.6 * VerificationRate)
 *
 * @param {Array} areaReports
 * @returns {Object} score details
 */
export function calculateAreaCleanliness(areaReports = []) {
    if (!Array.isArray(areaReports) || areaReports.length === 0) {
        return {
            score: 100,
            levelObj: getCleanlinessLevel(100),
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
    const collectionRate = Math.round((collectedCount / totalReports) * 100);
    const verificationRate = Math.round((verifiedCount / totalReports) * 100);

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

    // Penalties
    const penaltyPoints = unverifiedHigh * 16 + unverifiedMedium * 9 + unverifiedLow * 4 + pendingCount * 6;
    const avgPenalty = penaltyPoints / totalReports;

    let baseScore = 100 - avgPenalty * 4;

    // Municipal verification recovery multiplier:
    // If reports are verified by municipality after collection, score recovers up to 100%
    const verificationFactor = 0.4 + 0.6 * (verificationRate / 100);
    let finalScore = Math.round(baseScore * verificationFactor);

    finalScore = Math.max(0, Math.min(100, finalScore));

    return {
        score: finalScore,
        levelObj: getCleanlinessLevel(finalScore),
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
