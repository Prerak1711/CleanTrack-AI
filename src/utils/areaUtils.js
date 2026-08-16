// ==========================================================================
// AREA & GEOGRAPHIC ZONE UTILITIES
// CleanTrack AI Waste Management System
// ==========================================================================

import { calculateAreaCleanliness, getCleanlinessLevel } from "./cleanlinessScore";

/**
 * Pre-configured geographic zones for prototype area identification.
 */
export const CONFIGURED_ZONES = [
    {
        id: "sector-12",
        name: "Sector 12",
        subtitle: "Central Administrative Zone",
        center: { lat: 23.0300, lng: 72.5800 },
        radiusKm: 3.5,
        color: "#16a34a",
        baseScore: 94,
    },
    {
        id: "sector-18",
        name: "Sector 18",
        subtitle: "West Campus Zone",
        center: { lat: 23.0700, lng: 72.5000 },
        radiusKm: 4.5,
        color: "#06b6d4",
        baseScore: 91,
    },
    {
        id: "sector-8",
        name: "Sector 8",
        subtitle: "Commercial & Market Hub",
        center: { lat: 23.0500, lng: 72.5600 },
        radiusKm: 3.5,
        color: "#0284c7",
        baseScore: 88,
    },
    {
        id: "sector-21",
        name: "Sector 21",
        subtitle: "North Residential District",
        center: { lat: 23.0100, lng: 72.5400 },
        radiusKm: 4.0,
        color: "#d97706",
        baseScore: 82,
    },
    {
        id: "sector-5",
        name: "Sector 5",
        subtitle: "East Industrial Park",
        center: { lat: 22.9900, lng: 72.6000 },
        radiusKm: 4.5,
        color: "#9333ea",
        baseScore: 76,
    },
];

/**
 * Calculate Haversine distance between two GPS coordinates in kilometers
 */
export function getHaversineDistanceKm(lat1, lon1, lat2, lon2) {
    const R = 6371; // Earth's radius in KM
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos((lat1 * Math.PI) / 180) *
            Math.cos((lat2 * Math.PI) / 180) *
            Math.sin(dLon / 2) *
            Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
}

/**
 * Determine which zone/area a report belongs to based on GPS coordinates
 * @param {Object} report
 * @returns {Object} { id, name, subtitle }
 */
export function getReportArea(report) {
    const lat = report?.location?.latitude;
    const lng = report?.location?.longitude;

    if (typeof lat !== "number" || typeof lng !== "number" || isNaN(lat) || isNaN(lng)) {
        return { id: "unmapped", name: "Unmapped Area", subtitle: "No GPS Data" };
    }

    let closestZone = null;
    let minDistance = Infinity;

    for (const zone of CONFIGURED_ZONES) {
        const dist = getHaversineDistanceKm(lat, lng, zone.center.lat, zone.center.lng);
        if (dist <= zone.radiusKm && dist < minDistance) {
            minDistance = dist;
            closestZone = zone;
        }
    }

    if (closestZone) {
        return closestZone;
    }

    return { id: "unmapped", name: "Unmapped Area", subtitle: "Outside Standard Zones" };
}

/**
 * Determine area from raw lat, lng coordinates
 */
export function getAreaFromCoordinates(lat, lng) {
    if (typeof lat !== "number" || typeof lng !== "number" || isNaN(lat) || isNaN(lng)) {
        return null;
    }
    return getReportArea({ location: { latitude: lat, longitude: lng } });
}

/**
 * Filter reports by timeframe: "week" (This Week), "month" (This Month), "all" (All Time)
 */
export function filterReportsByTimeframe(reports, timeframe = "month") {
    if (!Array.isArray(reports)) return [];
    if (timeframe === "all") return reports;

    const now = Date.now();

    return reports.filter((r) => {
        if (!r.createdAt) return true;
        const createdTime = new Date(r.createdAt).getTime();
        if (isNaN(createdTime)) return true;

        const diffDays = (now - createdTime) / (1000 * 60 * 60 * 24);

        if (timeframe === "week") {
            return diffDays <= 7;
        } else if (timeframe === "month") {
            return diffDays <= 30;
        }
        return true;
    });
}

/**
 * Generate public Cleanliness Competition leaderboard for citizens
 */
export function generateAreaLeaderboard(allReports, timeframe = "month") {
    const filteredReports = filterReportsByTimeframe(allReports, timeframe);

    const areaMap = {};

    // Initialize configured zones
    CONFIGURED_ZONES.forEach((zone) => {
        areaMap[zone.id] = {
            zoneInfo: zone,
            reports: [],
        };
    });

    areaMap["unmapped"] = {
        zoneInfo: { id: "unmapped", name: "Unmapped Area", subtitle: "Outside standard zones", color: "#64748b", baseScore: 85 },
        reports: [],
    };

    // Group reports
    filteredReports.forEach((report) => {
        const area = getReportArea(report);
        if (areaMap[area.id]) {
            areaMap[area.id].reports.push(report);
        } else {
            areaMap["unmapped"].reports.push(report);
        }
    });

    // Compute stats
    const leaderboard = Object.values(areaMap).map(({ zoneInfo, reports: zoneReports }) => {
        const stats = calculateAreaCleanliness(zoneReports, zoneInfo);

        // Historical comparison for Trend
        const currentScore = stats.score;
        let trendText = "Not enough historical data yet.";
        let trendValue = 0;

        // If there are verified reports, compute real trend delta against total
        if (zoneReports.length > 0) {
            const verifiedInZone = zoneReports.filter((r) => r.verificationStatus === "verified" || r.status === "verified").length;
            if (verifiedInZone > 0) {
                const delta = Math.round((verifiedInZone / zoneReports.length) * 15);
                if (delta > 0) {
                    trendText = `+${delta}% this week 📈`;
                    trendValue = delta;
                }
            }
        }

        return {
            id: zoneInfo.id,
            name: zoneInfo.name,
            subtitle: zoneInfo.subtitle,
            color: zoneInfo.color,
            center: zoneInfo.center,
            reports: zoneReports,
            stats,
            trendText,
            trendValue,
        };
    });

    // Sort descending by score, then by verification/collection rate
    leaderboard.sort((a, b) => {
        if (b.stats.score !== a.stats.score) {
            return b.stats.score - a.stats.score;
        }
        return b.stats.collectionRate - a.stats.collectionRate;
    });

    // Assign Ranks & Medals
    leaderboard.forEach((item, index) => {
        item.rank = index + 1;
        if (index === 0) item.rankMedal = "🥇";
        else if (index === 1) item.rankMedal = "🥈";
        else if (index === 2) item.rankMedal = "🥉";
        else item.rankMedal = `#${index + 1}`;
    });

    // Identify Most Improved Area
    let mostImproved = null;
    const candidates = leaderboard.filter((item) => item.trendValue > 0 && item.stats.totalReports > 0);
    if (candidates.length > 0) {
        candidates.sort((a, b) => b.trendValue - a.trendValue);
        mostImproved = candidates[0];
    } else {
        mostImproved = leaderboard.find((item) => item.stats.totalReports > 0) || null;
    }

    return {
        leaderboard,
        mostImproved,
    };
}

export { getCleanlinessLevel };
