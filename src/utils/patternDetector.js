/**
 * CleanTrack AI - Illegal Dumping Pattern Detector (Client-side & Demo Engine)
 * Provides geographical clustering, temporal recurrence analysis, medical/hazardous waste detection,
 * explainable 0–100 risk scoring, and realistic demo scenarios.
 */

export const DEFAULT_RADIUS_METERS = 100;

// Keywords for identifying medical and hazardous waste
export const MEDICAL_HAZARDOUS_KEYWORDS = [
    "syringe", "needle", "gloves", "glove", "medical", "mask", "medicine",
    "pharma", "bandage", "vial", "blister", "hazard", "biohazard",
    "broken-glass", "chemical", "hospital", "toxic", "injection"
];

/**
 * Great-circle distance between two GPS coordinates in meters (Haversine formula).
 */
export function haversineDistanceMeters(lat1, lon1, lat2, lon2) {
    const R = 6371000; // meters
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
 * Detect medical and hazardous items in a report.
 */
export function detectMedicalWasteInReport(report) {
    const detectedItems = new Set();
    const cat = String(report.category || "").toLowerCase();
    
    MEDICAL_HAZARDOUS_KEYWORDS.forEach((kw) => {
        if (cat.includes(kw)) {
            detectedItems.add(report.category || "Medical Waste");
        }
    });

    if (Array.isArray(report.detections)) {
        report.detections.forEach((d) => {
            const name = String(d.className || "").toLowerCase();
            MEDICAL_HAZARDOUS_KEYWORDS.forEach((kw) => {
                if (name.includes(kw)) {
                    detectedItems.add(d.className);
                }
            });
            if (d.className === "Broken-glass" || d.className === "Cigarette") {
                detectedItems.add(d.className);
            }
        });
    }

    const desc = `${report.description || ""} ${report.severityReason || ""}`.toLowerCase();
    MEDICAL_HAZARDOUS_KEYWORDS.forEach((kw) => {
        if (desc.includes(kw)) {
            detectedItems.add(kw.charAt(0).toUpperCase() + kw.slice(1));
        }
    });

    const items = Array.from(detectedItems);
    return {
        hasMedical: items.length > 0,
        itemsCount: items.length,
        items,
    };
}

/**
 * Analyze temporal pattern of timestamps.
 */
export function analyzeTimePatterns(timestamps) {
    if (!timestamps || timestamps.length === 0) {
        return {
            uniqueDates: 0,
            patterns: ["Single incident reported"],
            spanDays: 0,
            isNightPattern: false,
            isWeekendPattern: false,
            isAccelerating: false,
            recent7dCount: 0,
        };
    }

    const validDates = timestamps.map((ts) => new Date(ts)).filter((d) => !isNaN(d.getTime()));
    if (validDates.length === 0) {
        return {
            uniqueDates: 0,
            patterns: ["Single incident reported"],
            spanDays: 0,
            isNightPattern: false,
            isWeekendPattern: false,
            isAccelerating: false,
            recent7dCount: 0,
        };
    }

    validDates.sort((a, b) => a - b);
    const dateStrings = new Set(validDates.map((d) => d.toISOString().slice(0, 10)));
    const uniqueDates = dateStrings.size;
    const spanDays = Math.max(0, (validDates[validDates.length - 1] - validDates[0]) / (1000 * 60 * 60 * 24));

    // Night hours: 20:00 - 06:00
    const nightCount = validDates.filter((d) => d.getHours() >= 20 || d.getHours() < 6).length;
    const nightRatio = nightCount / validDates.length;

    // Weekend hours: Saturday (6) / Sunday (0)
    const weekendCount = validDates.filter((d) => d.getDay() === 0 || d.getDay() === 6).length;
    const weekendRatio = weekendCount / validDates.length;

    // Recent 7 days
    const now = Date.now();
    const recent7dCount = validDates.filter((d) => now - d.getTime() <= 7 * 24 * 60 * 60 * 1000).length;
    const isAccelerating = recent7dCount >= validDates.length * 0.5 && validDates.length >= 3;

    const patterns = [];
    if (uniqueDates >= 4) {
        patterns.push("Recurring dumping detected across multiple dates");
    } else if (uniqueDates >= 2) {
        patterns.push("Repeated waste dumping reported on multiple days");
    } else if (validDates.length >= 2) {
        patterns.push("Multiple reports submitted in close time window");
    }

    if (nightRatio >= 0.4 && nightCount >= 2) {
        patterns.push("Elevated dumping activity during night hours (8 PM - 6 AM)");
    }
    if (weekendRatio >= 0.4 && weekendCount >= 2) {
        patterns.push("Elevated dumping activity during weekends");
    }
    if (isAccelerating) {
        patterns.push("Accelerating report frequency in recent 7 days");
    }

    if (patterns.length === 0) {
        patterns.push("Recurring dumping pattern detected in this area");
    }

    return {
        uniqueDates,
        patterns,
        spanDays: Math.round(spanDays * 10) / 10,
        isNightPattern: nightRatio >= 0.4 && nightCount >= 2,
        isWeekendPattern: weekendRatio >= 0.4 && weekendCount >= 2,
        isAccelerating,
        recent7dCount,
    };
}

/**
 * Transparent, explainable risk score calculator (0–100).
 */
export function calculateRiskScore({
    reportCount,
    uniqueDates,
    severities,
    hasMedical,
    medicalReportsCount,
    recent7dCount,
    avgConfidence,
}) {
    // 1. Report frequency (0 - 25)
    let freqScore = 5;
    if (reportCount >= 10) freqScore = 25;
    else if (reportCount >= 6) freqScore = 20;
    else if (reportCount >= 4) freqScore = 15;
    else if (reportCount >= 2) freqScore = 10;

    // 2. Recurrence / Unique dates (0 - 25)
    let recurScore = 5;
    if (uniqueDates >= 5) recurScore = 25;
    else if (uniqueDates >= 3) recurScore = 18;
    else if (uniqueDates >= 2) recurScore = 12;

    // 3. Severity (0 - 20)
    const highCount = severities.filter((s) => String(s).toLowerCase() === "high").length;
    const medCount = severities.filter((s) => String(s).toLowerCase() === "medium").length;
    let sevScore = 5;
    if (highCount >= 2) sevScore = 20;
    else if (highCount >= 1) sevScore = 15;
    else if (medCount >= 1) sevScore = 10;

    // 4. Hazardous / Medical waste multiplier (0 - 25)
    let hazardScore = 0;
    if (hasMedical) {
        if (medicalReportsCount >= 3) hazardScore = 25;
        else if (medicalReportsCount >= 2) hazardScore = 20;
        else hazardScore = 15;
    }

    // 5. Recency (0 - 10)
    let recencyScore = 2;
    if (recent7dCount >= 3) recencyScore = 10;
    else if (recent7dCount >= 1) recencyScore = 6;

    let rawTotal = freqScore + recurScore + sevScore + hazardScore + recencyScore;
    if (avgConfidence >= 0.85) rawTotal += 3;

    let finalScore = Math.max(0, Math.min(100, rawTotal));

    let riskLevel = "LOW";
    // Medical waste recurrence across dates triggers HIGH risk
    if (finalScore >= 70 || (hasMedical && medicalReportsCount >= 2 && uniqueDates >= 2)) {
        riskLevel = "HIGH";
        finalScore = Math.max(finalScore, 75);
    } else if (finalScore >= 40) {
        riskLevel = "MEDIUM";
    }

    return {
        riskScore: finalScore,
        riskLevel,
        factors: {
            report_frequency_score: freqScore,
            recurrence_score: recurScore,
            severity_score: sevScore,
            hazardous_waste_score: hazardScore,
            recency_score: recencyScore,
        },
    };
}

/**
 * Cluster reports geographically and compute illegal dumping hotspots.
 */
export function calculateDumpingHotspots(reports = [], options = {}) {
    const radiusMeters = options.radiusMeters || DEFAULT_RADIUS_METERS;
    const minReports = options.minReports || 2;

    const validReports = reports.filter((r) => {
        const lat = r?.location?.latitude ?? r?.latitude;
        const lng = r?.location?.longitude ?? r?.longitude;
        return typeof lat === "number" && typeof lng === "number" && !isNaN(lat) && !isNaN(lng) && (lat !== 0 || lng !== 0);
    }).map((r) => ({
        id: r.id || `rep-${Math.random()}`,
        createdAt: r.createdAt || r.created_at || new Date().toISOString(),
        lat: r?.location?.latitude ?? r?.latitude,
        lng: r?.location?.longitude ?? r?.longitude,
        category: r.category || "Unknown",
        severity: r.severity || "Low",
        confidence: Number(r.confidence) || 0.0,
        objectCount: Number(r.objectCount || r.object_count) || 1,
        detections: r.detections || [],
        description: r.description || "",
        severityReason: r.severityReason || r.severity_reason || "",
        status: r.status || "reported",
        verificationStatus: r.verificationStatus || r.verification_status || "pending",
        image: r.image || r.image_url,
    }));

    if (validReports.length === 0) {
        return {
            hotspots: [],
            summary: {
                total_hotspots: 0,
                high_risk_count: 0,
                medium_risk_count: 0,
                low_risk_count: 0,
                medical_hotspots_count: 0,
                radius_meters: radiusMeters,
            },
        };
    }

    // Centroid clustering
    const clusters = [];
    const assigned = new Set();

    for (let i = 0; i < validReports.length; i++) {
        if (assigned.has(i)) continue;

        const cluster = [validReports[i]];
        assigned.add(i);

        for (let j = 0; j < validReports.length; j++) {
            if (assigned.has(j)) continue;

            const cLat = cluster.reduce((sum, r) => sum + r.lat, 0) / cluster.length;
            const cLng = cluster.reduce((sum, r) => sum + r.lng, 0) / cluster.length;

            const dist = haversineDistanceMeters(cLat, cLng, validReports[j].lat, validReports[j].lng);
            if (dist <= radiusMeters) {
                cluster.push(validReports[j]);
                assigned.add(j);
            }
        }

        clusters.push(cluster);
    }

    const hotspots = [];
    let highCount = 0;
    let medCount = 0;
    let lowCount = 0;
    let medicalHotspotCount = 0;

    clusters.forEach((cluster, idx) => {
        let hasMedical = false;
        let medicalReportCount = 0;
        const allMedicalItems = [];

        cluster.forEach((r) => {
            const medAnalysis = detectMedicalWasteInReport(r);
            if (medAnalysis.hasMedical) {
                hasMedical = true;
                medicalReportCount++;
                allMedicalItems.push(...medAnalysis.items);
            }
        });

        if (cluster.length < minReports && !hasMedical) {
            return;
        }

        const cLat = cluster.reduce((sum, r) => sum + r.lat, 0) / cluster.length;
        const cLng = cluster.reduce((sum, r) => sum + r.lng, 0) / cluster.length;

        const timestamps = cluster.map((r) => r.createdAt);
        const timeAnalysis = analyzeTimePatterns(timestamps);

        // Dominant category
        const catMap = {};
        cluster.forEach((r) => {
            catMap[r.category] = (catMap[r.category] || 0) + 1;
        });
        let dominantCategory = Object.keys(catMap).sort((a, b) => catMap[b] - catMap[a])[0] || "Mixed Waste";
        if (hasMedical) dominantCategory = "Medical / Hazardous Waste";

        const severities = cluster.map((r) => r.severity);
        const avgConfidence = cluster.reduce((sum, r) => sum + r.confidence, 0) / cluster.length;

        const riskResult = calculateRiskScore({
            reportCount: cluster.length,
            uniqueDates: timeAnalysis.uniqueDates,
            severities,
            hasMedical,
            medicalReportsCount: medicalReportCount,
            recent7dCount: timeAnalysis.recent7dCount,
            avgConfidence,
        });

        const riskScore = riskResult.riskScore;
        const riskLevel = riskResult.riskLevel;

        let recommendedAction = "Routine municipal monitoring and driver route sweep recommended.";
        if (riskLevel === "HIGH") {
            highCount++;
            recommendedAction = "Immediate municipal inspection and targeted surveillance recommended.";
        } else if (riskLevel === "MEDIUM") {
            medCount++;
            recommendedAction = "Scheduled municipal verification and cleanup dispatch recommended.";
        } else {
            lowCount++;
        }

        if (hasMedical) {
            medicalHotspotCount++;
            recommendedAction = "PRIORITY BIOHAZARD: Hazardous medical waste protocol and municipal inspection required.";
        }

        const sortedReports = [...cluster].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
        const firstReported = sortedReports[0]?.createdAt;
        const lastReported = sortedReports[sortedReports.length - 1]?.createdAt;

        hotspots.push({
            id: `hotspot-${String(idx + 1).padStart(3, "0")}`,
            latitude: Math.round(cLat * 1000000) / 1000000,
            longitude: Math.round(cLng * 1000000) / 1000000,
            radius_meters: radiusMeters,
            risk_level: riskLevel,
            risk_score: riskScore,
            report_count: cluster.length,
            unique_dates: Math.max(1, timeAnalysis.uniqueDates),
            dominant_category: dominantCategory,
            has_medical_waste: hasMedical,
            medical_item_count: Array.from(new Set(allMedicalItems)).length,
            medical_items: Array.from(new Set(allMedicalItems)),
            first_reported: firstReported,
            last_reported: lastReported,
            pattern: timeAnalysis.patterns[0] || "Recurring dumping pattern detected",
            patterns_detected: timeAnalysis.patterns,
            recommended_action: recommendedAction,
            risk_factors: riskResult.factors,
            report_ids: cluster.map((r) => r.id),
            reports_summary: cluster.map((r) => ({
                id: r.id,
                createdAt: r.createdAt,
                category: r.category,
                severity: r.severity,
                confidence: r.confidence,
                status: r.status,
                verificationStatus: r.verificationStatus,
                image: r.image,
            })),
        });
    });

    hotspots.sort((a, b) => b.risk_score - a.risk_score);

    return {
        hotspots,
        summary: {
            total_hotspots: hotspots.length,
            high_risk_count: highCount,
            medium_risk_count: medCount,
            low_risk_count: lowCount,
            medical_hotspots_count: medicalHotspotCount,
            radius_meters: radiusMeters,
        },
    };
}

/**
 * Generate a realistic demo dataset simulating recurring illegal dumping hotspots,
 * including a high-risk medical waste dumping area near Civil Hospital.
 * Clearly tagged with isDemo: true.
 */
export function generateDemoHotspotReports() {
    const now = new Date();
    const d = (daysAgo, hour = 14) => {
        const dt = new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000);
        dt.setHours(hour, Math.floor(Math.random() * 50), 0);
        return dt.toISOString();
    };

    return [
        // ==========================================
        // HOTSPOT 1: Near Civil Hospital (HIGH RISK - Medical Waste Recurrence)
        // Lat: 23.0535, Lng: 72.5932
        // ==========================================
        {
            id: "DEMO-MED-01",
            isDemo: true,
            createdAt: d(1, 23), // Night
            location: { latitude: 23.05352, longitude: 72.59321, accuracy: 5 },
            category: "Medical Waste",
            severity: "High",
            confidence: 0.94,
            objectCount: 6,
            detections: [
                { className: "syringe", confidence: 0.95 },
                { className: "gloves", confidence: 0.91 },
                { className: "medical_waste", confidence: 0.96 }
            ],
            description: "Discarded medical syringes and surgical gloves in empty roadside plot behind Civil Hospital.",
            severityReason: "Hazardous biomedical waste accumulation detected.",
            status: "reported",
            verificationStatus: "pending",
            reporterName: "Dr. R. Mehta (Civic Watch)",
            image: "https://images.unsplash.com/photo-1584744982491-665216d95f8b?w=600&auto=format&fit=crop&q=80",
        },
        {
            id: "DEMO-MED-02",
            isDemo: true,
            createdAt: d(3, 22), // Night
            location: { latitude: 23.05361, longitude: 72.59315, accuracy: 8 },
            category: "Medical Waste",
            severity: "High",
            confidence: 0.91,
            objectCount: 8,
            detections: [
                { className: "syringe", confidence: 0.92 },
                { className: "medicine packaging", confidence: 0.89 },
                { className: "gloves", confidence: 0.90 }
            ],
            description: "Repeated dumping of used medical gloves and vials along perimeter wall.",
            severityReason: "High-risk biomedical refuse dumped in open civic area.",
            status: "reported",
            verificationStatus: "pending",
            reporterName: "P. Patel",
            image: "https://images.unsplash.com/photo-1584744982491-665216d95f8b?w=600&auto=format&fit=crop&q=80",
        },
        {
            id: "DEMO-MED-03",
            isDemo: true,
            createdAt: d(7, 2), // Late night
            location: { latitude: 23.05348, longitude: 72.59328, accuracy: 6 },
            category: "Medical Waste",
            severity: "High",
            confidence: 0.88,
            objectCount: 5,
            detections: [
                { className: "syringe", confidence: 0.89 },
                { className: "needle", confidence: 0.93 }
            ],
            description: "Sharp biohazard items dumped at night near hospital drainage corner.",
            severityReason: "Dangerous sharps and needles posing public infection hazard.",
            status: "reported",
            verificationStatus: "pending",
            reporterName: "Security Guard A.",
            image: "https://images.unsplash.com/photo-1584744982491-665216d95f8b?w=600&auto=format&fit=crop&q=80",
        },
        {
            id: "DEMO-MED-04",
            isDemo: true,
            createdAt: d(12, 19),
            location: { latitude: 23.05355, longitude: 72.59325, accuracy: 7 },
            category: "Broken-glass",
            severity: "Medium",
            confidence: 0.86,
            objectCount: 4,
            detections: [{ className: "Broken-glass", confidence: 0.91 }],
            description: "Medicine bottles and shattered glass ampoules.",
            severityReason: "Sharp biohazard glass on footpath.",
            status: "reported",
            verificationStatus: "pending",
            reporterName: "A. Shah",
        },

        // ==========================================
        // HOTSPOT 2: Ring Road Bridge Flyover (MEDIUM RISK - Heavy Plastic & Bags)
        // Lat: 23.0125, Lng: 72.5254
        // ==========================================
        {
            id: "DEMO-PLAST-01",
            isDemo: true,
            createdAt: d(2, 8),
            location: { latitude: 23.01251, longitude: 72.52541, accuracy: 4 },
            category: "Plastic-bag-wrapper",
            severity: "Medium",
            confidence: 0.92,
            objectCount: 9,
            detections: [
                { className: "Plastic-bag-wrapper", confidence: 0.95 },
                { className: "Bottle", confidence: 0.90 }
            ],
            description: "Garbage bags and plastic sacks dumped under the overbridge.",
            severityReason: "Multiple plastic containers and polythene accumulation.",
            status: "reported",
            verificationStatus: "pending",
            reporterName: "K. Joshi",
        },
        {
            id: "DEMO-PLAST-02",
            isDemo: true,
            createdAt: d(5, 7),
            location: { latitude: 23.01248, longitude: 72.52538, accuracy: 5 },
            category: "Plastic-container",
            severity: "Medium",
            confidence: 0.89,
            objectCount: 7,
            detections: [{ className: "Plastic-container", confidence: 0.93 }],
            description: "Commercial plastic packaging left on roadside corner.",
            severityReason: "Recurring plastic refuse dumping.",
            status: "reported",
            verificationStatus: "pending",
            reporterName: "Morning Walker S.",
        },
        {
            id: "DEMO-PLAST-03",
            isDemo: true,
            createdAt: d(10, 21),
            location: { latitude: 23.01256, longitude: 72.52545, accuracy: 6 },
            category: "Bottle",
            severity: "Low",
            confidence: 0.85,
            objectCount: 4,
            detections: [{ className: "Bottle", confidence: 0.88 }],
            description: "Discarded bottles and beverage containers.",
            severityReason: "Litter scatter along bridge ramp.",
            status: "reported",
            verificationStatus: "pending",
            reporterName: "Citizen User",
        },

        // ==========================================
        // HOTSPOT 3: Railway Goods Yard Road (MEDIUM RISK - Weekend dumping)
        // Lat: 23.0381, Lng: 72.5623
        // ==========================================
        {
            id: "DEMO-RAIL-01",
            isDemo: true,
            createdAt: d(4, 22),
            location: { latitude: 23.03812, longitude: 72.56231, accuracy: 6 },
            category: "Carton",
            severity: "Medium",
            confidence: 0.91,
            objectCount: 6,
            detections: [{ className: "Carton", confidence: 0.92 }],
            description: "Industrial cardboard cartons dumped outside goods gate.",
            severityReason: "Commercial packaging waste.",
            status: "reported",
            verificationStatus: "pending",
            reporterName: "R. Sharma",
        },
        {
            id: "DEMO-RAIL-02",
            isDemo: true,
            createdAt: d(11, 23),
            location: { latitude: 23.03808, longitude: 72.56228, accuracy: 7 },
            category: "Styrofoam-piece",
            severity: "Medium",
            confidence: 0.87,
            objectCount: 5,
            detections: [{ className: "Styrofoam-piece", confidence: 0.90 }],
            description: "Thermocol and packaging insulation dumped during weekend night.",
            severityReason: "Bulky packaging litter.",
            status: "reported",
            verificationStatus: "pending",
            reporterName: "Auto Driver N.",
        }
    ];
}
