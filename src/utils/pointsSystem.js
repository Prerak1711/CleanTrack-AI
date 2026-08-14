// ==========================================================================
// CLEANTRACK AI — CLEANPOINTS & REWARDS ENGINE
// Deterministic Verification-Only Points & Community Leaderboard Utility
// ==========================================================================

import { getAllReports, verifyReport } from "./reportStorage";

/**
 * CleanPoints Constants
 */
export const POINTS_PER_VERIFIED_REPORT = 10;

/**
 * Get total verified CleanPoints for a citizen
 * RULE: Points are ONLY awarded when verificationStatus === "verified"
 * @param {string} userId
 * @param {Array} customReports
 * @returns {number} total points
 */
export function getCitizenPoints(userId, customReports = null) {
    const reports = customReports || getAllReports();

    if (!Array.isArray(reports) || reports.length === 0) {
        return 0;
    }

    const citizenVerified = reports.filter((r) => {
        if (!r || r.verificationStatus !== "verified") return false;
        if (!userId) return true; // If no specific userId, return all verified
        return r.userId === userId || r.reporterId === userId;
    });

    return citizenVerified.length * POINTS_PER_VERIFIED_REPORT;
}

/**
 * Get total verified report count for a citizen
 * @param {string} userId
 * @param {Array} customReports
 * @returns {number} verified count
 */
export function getVerifiedReportCount(userId, customReports = null) {
    const reports = customReports || getAllReports();

    if (!Array.isArray(reports) || reports.length === 0) {
        return 0;
    }

    return reports.filter((r) => {
        if (!r || r.verificationStatus !== "verified") return false;
        if (!userId) return true;
        return r.userId === userId || r.reporterId === userId;
    }).length;
}

/**
 * Get point history log for a citizen
 * @param {string} userId
 * @param {Array} customReports
 * @returns {Array} transaction history
 */
export function getCitizenPointHistory(userId, customReports = null) {
    const reports = customReports || getAllReports();

    if (!Array.isArray(reports) || reports.length === 0) {
        return [];
    }

    const verified = reports.filter((r) => {
        if (!r || r.verificationStatus !== "verified") return false;
        if (!userId) return true;
        return r.userId === userId || r.reporterId === userId;
    });

    return verified.map((r) => {
        const dateStr = r.verifiedAt
            ? new Date(r.verifiedAt).toLocaleDateString()
            : (r.createdAt ? new Date(r.createdAt).toLocaleDateString() : "Today");

        return {
            id: r.id,
            title: `Report ${r.id} verified`,
            subtitle: `${r.category || "Waste Spot"} • Municipal Clearance Confirmed`,
            points: `+${POINTS_PER_VERIFIED_REPORT} CleanPoints`,
            pointsNum: POINTS_PER_VERIFIED_REPORT,
            date: dateStr,
        };
    });
}

/**
 * Safely award verification points to a report
 * ANTI-DUPLICATION GUARANTEE: Never awards points twice for the same report.
 * @param {string} reportId
 * @returns {Object|null} updated report
 */
export function awardVerificationPoints(reportId) {
    return verifyReport(reportId, "verified");
}

/**
 * Generate Community CleanPoints Leaderboard across citizens
 * @param {Array} customReports
 * @returns {Array} community leaderboard
 */
export function getCleanPointsLeaderboard(customReports = null) {
    const reports = customReports || getAllReports();

    // Default community citizen accounts for prototype leaderboard richness
    const communityUsers = [
        { id: "user-aarav", name: "Aarav Sharma", baseVerified: 12 },
        { id: "user-priya", name: "Priya Patel", baseVerified: 9 },
        { id: "user-rahul", name: "Rahul Verma", baseVerified: 7 },
        { id: "user-neha", name: "Neha Gupta", baseVerified: 5 },
    ];

    // Compute real user stats from stored reports
    const userMap = {};

    // Seed defaults
    communityUsers.forEach((user) => {
        userMap[user.id] = {
            id: user.id,
            name: user.name,
            verifiedCount: user.baseVerified,
            points: user.baseVerified * POINTS_PER_VERIFIED_REPORT,
        };
    });

    // Add active citizen reports
    reports.forEach((r) => {
        if (!r || r.verificationStatus !== "verified") return;
        const uid = r.userId || r.reporterId || "citizen-001";
        const uname = r.reporterName || "Prerak (Citizen)";

        if (!userMap[uid]) {
            userMap[uid] = {
                id: uid,
                name: uname,
                verifiedCount: 0,
                points: 0,
            };
        }

        userMap[uid].verifiedCount += 1;
        userMap[uid].points += POINTS_PER_VERIFIED_REPORT;
    });

    const leaderboardList = Object.values(userMap);

    // Sort descending by CleanPoints, then by verified count
    leaderboardList.sort((a, b) => {
        if (b.points !== a.points) {
            return b.points - a.points;
        }
        return b.verifiedCount - a.verifiedCount;
    });

    // Assign Ranks & Medals
    leaderboardList.forEach((item, index) => {
        item.rank = index + 1;
        if (index === 0) item.rankMedal = "🥇";
        else if (index === 1) item.rankMedal = "🥈";
        else if (index === 2) item.rankMedal = "🥉";
        else item.rankMedal = `#${index + 1}`;
    });

    return leaderboardList;
}
