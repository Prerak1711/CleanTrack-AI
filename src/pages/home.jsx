import { useState, useEffect, useMemo } from "react";
import {
    ArrowRight,
    Camera,
    CheckCircle2,
    ChevronRight,
    MapPin,
    Menu,
    Recycle,
    ShieldCheck,
    Sparkles,
    Truck,
    X,
    Trophy,
    Flame,
    Clock,
    Award,
    FileText,
    Home as HomeIcon,
    BarChart3,
    HelpCircle,
    Check,
    Users,
    Navigation,
    Activity,
} from "lucide-react";

import { useTranslation } from "react-i18next";
import { getAllReports, isReportOwner } from "../utils/reportStorage";
import { generateAreaLeaderboard, getAreaFromCoordinates } from "../utils/areaUtils";
import {
    getCitizenPoints,
    getVerifiedReportCount,
    getCleanPointsLeaderboard,
} from "../utils/pointsSystem";
import { useAuth } from "../context/AuthContext";
import { formatLocalizedDate } from "../i18n";
import LanguageSelector from "../components/LanguageSelector";
import ThemeToggle from "../components/ThemeToggle";
import MultilingualChat from "../components/MultilingualChat";
import { calculateDumpingHotspots, haversineDistanceMeters } from "../utils/patternDetector";

import "./home.css";

// Authoritative scene-to-label mapping
const SCENE_NAMES = {
    overflowing_bin: "Overflowing Garbage Bin",
    garbage_accumulation: "Garbage Pile / Accumulation",
    roadside_dumping: "Roadside Waste Dumping",
    scattered_waste: "Scattered Street Waste",
    normal_waste: "Litter & Waste Items",
    illegal_dumping: "Illegal Waste Dumping",
    garbage_pile: "Garbage Pile",
    littered_area: "Littered Area",
};

function getDisplayCategory(report, t) {
    if (!report) return "Waste Report";
    if (report.sceneType && SCENE_NAMES[report.sceneType]) {
        return SCENE_NAMES[report.sceneType];
    }
    if (report.category && !report.category.includes("-") && report.category !== "No waste detected") {
        return report.category;
    }
    return report.category || "Mixed Municipal Waste";
}

export default function Home({
    onReportWaste = () => {},
    onMyReports = () => {},
}) {
    const { t, i18n } = useTranslation();
    const { currentUser, logout } = useAuth();
    const [mobileMenu, setMobileMenu] = useState(false);
    const [reports, setReports] = useState(() => getAllReports());
    const [timeframe, setTimeframe] = useState("week"); // "week" | "month" | "all"
    const [userLocation, setUserLocation] = useState(null);
    const [selectedReportModal, setSelectedReportModal] = useState(null);
    const [selectedAreaModal, setSelectedAreaModal] = useState(null);

    // Live storage sync
    useEffect(() => {
        const updateData = () => setReports(getAllReports());
        window.addEventListener("storage", updateData);
        window.addEventListener("cleantrack_reports_updated", updateData);
        const interval = setInterval(updateData, 3000);

        return () => {
            window.removeEventListener("storage", updateData);
            window.removeEventListener("cleantrack_reports_updated", updateData);
            clearInterval(interval);
        };
    }, []);

    // Geolocation for local area match
    useEffect(() => {
        if (navigator.geolocation) {
            navigator.geolocation.getCurrentPosition(
                (pos) => {
                    const matchedArea = getAreaFromCoordinates(pos.coords.latitude, pos.coords.longitude);
                    setUserLocation({
                        latitude: pos.coords.latitude,
                        longitude: pos.coords.longitude,
                        area: matchedArea,
                    });
                },
                (err) => {
                    console.warn("User geolocation notice:", err.message);
                },
                { timeout: 10000 }
            );
        }
    }, []);

    // Area Cleanliness Leaderboard
    const { leaderboard, mostImproved } = useMemo(() => {
        return generateAreaLeaderboard(reports, timeframe);
    }, [reports, timeframe]);

    // User's Local Area match
    const userAreaItem = useMemo(() => {
        if (!userLocation?.area) {
            return leaderboard.length > 0 ? leaderboard[0] : null;
        }
        return leaderboard.find((item) => item.id === userLocation.area.id) || (leaderboard.length > 0 ? leaderboard[0] : null);
    }, [userLocation, leaderboard]);

    // Safe Civic Hotspot Awareness (No internal formulas or user identities exposed)
    const nearbyRecurringHotspot = useMemo(() => {
        if (!userLocation?.latitude || !userLocation?.longitude || !reports?.length) return null;
        try {
            const analysis = calculateDumpingHotspots(reports, { minReports: 2 });
            const list = analysis?.hotspots || [];
            return list.find((h) => haversineDistanceMeters(userLocation.latitude, userLocation.longitude, h.latitude, h.longitude) <= 600);
        } catch {
            return null;
        }
    }, [userLocation, reports]);


    // Citizen CleanPoints & Real User Data
    const citizenPoints = useMemo(() => getCitizenPoints(currentUser, reports), [currentUser, reports]);
    const verifiedCount = useMemo(() => getVerifiedReportCount(currentUser, reports), [currentUser, reports]);
    const communityLeaderboard = useMemo(() => getCleanPointsLeaderboard(reports), [reports]);

    // User's strictly scoped reports
    const userReports = useMemo(() => {
        if (!Array.isArray(reports) || !currentUser) return [];
        return reports.filter((r) => isReportOwner(r, currentUser));
    }, [reports, currentUser]);

    // Resolved count
    const userResolvedCount = useMemo(() => {
        return userReports.filter(
            (r) => r.status === "collected" || r.verificationStatus === "verified"
        ).length;
    }, [userReports]);

    // User rank info
    const userRankInfo = useMemo(() => {
        if (!currentUser) return { rankMedal: "🌟", rank: "-" };
        const found = communityLeaderboard.find(
            (u) => u.id === currentUser.id || u.id === currentUser.uid || u.id === currentUser.email
        );
        return found ? { rankMedal: found.rankMedal, rank: found.rank } : { rankMedal: "🎖️", rank: "-" };
    }, [currentUser, communityLeaderboard]);

    // City-wide stats
    const cityImpactStats = useMemo(() => {
        const total = reports.length;
        const collected = reports.filter((r) => r.status === "collected" || r.status === "verified" || r.verificationStatus === "verified").length;
        const verified = reports.filter((r) => r.verificationStatus === "verified").length;
        const sectorsCount = leaderboard.length || 5;
        const resolutionRate = total > 0 ? Math.round((collected / total) * 100) : 100;
        return { total, collected, verified, sectorsCount, resolutionRate };
    }, [reports, leaderboard]);

    const formatDate = (dateStr) => {
        if (!dateStr) return t("common.recent", "Recent");
        return formatLocalizedDate(dateStr, i18n.language) || t("common.recent", "Recent");
    };

    const scrollToSection = (id) => {
        const el = document.getElementById(id);
        if (el) {
            el.scrollIntoView({ behavior: "smooth" });
        }
        setMobileMenu(false);
    };

    return (
        <div className="cleantrack-home-page">

            {/* ============================================================
                1. TOP NAVIGATION
               ============================================================ */}
            <header className="ct-top-nav">
                <div className="nav-container-max">
                    {/* LOGO */}
                    <div className="ct-nav-logo" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}>
                        <span className="logo-leaf-icon">🌿</span>
                        <span className="logo-brand-text">
                            CleanTrack <span className="logo-brand-ai">AI</span>
                        </span>
                    </div>

                    {/* DESKTOP NAV LINKS */}
                    <nav className="ct-desktop-nav-links" aria-label="Desktop Navigation">
                        <button className="nav-text-link active" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}>
                            {t("common.home", "Home")}
                        </button>
                        <button className="nav-text-link" onClick={() => scrollToSection("how-it-works")}>
                            {t("common.howItWorks", "How It Works")}
                        </button>
                        <button className="nav-text-link" onClick={() => scrollToSection("leaderboard")}>
                            {t("common.leaderboard", "Leaderboard")}
                        </button>
                        <button className="nav-text-link" onClick={() => scrollToSection("city-impact")}>
                            {t("common.cityImpact", "City Impact")}
                        </button>
                        <button className="nav-text-link" onClick={onMyReports}>
                            {t("common.myReports", "My Reports")}
                        </button>
                    </nav>

                    {/* DESKTOP RIGHT ACTIONS */}
                    <div className="ct-desktop-right-group">
                        <button className="ct-primary-report-btn" onClick={onReportWaste}>
                            <Camera size={16} />
                            <span>Report Waste →</span>
                        </button>

                        <ThemeToggle variant="compact" />

                        {currentUser && (
                            <div className="ct-user-profile-badge">
                                <span className="user-icon-tag">👤 {currentUser.name ? currentUser.name.split(" ")[0] : "Citizen"}</span>
                                <button className="logout-action-link" onClick={logout} title="Logout">
                                    Logout
                                </button>
                            </div>
                        )}
                    </div>

                    {/* MOBILE HAMBURGER BUTTON & THEME TOGGLE */}
                    <div className="ct-mobile-nav-toggle">
                        <ThemeToggle variant="compact" />
                        <button
                            className="hamburger-btn"
                            onClick={() => setMobileMenu(!mobileMenu)}
                            aria-label="Toggle Navigation Menu"
                        >
                            {mobileMenu ? <X size={24} /> : <Menu size={24} />}
                        </button>
                    </div>
                </div>
            </header>

            {/* MOBILE SLIDE-OUT DRAWER */}
            {mobileMenu && (
                <div className="mobile-menu-drawer-backdrop" onClick={() => setMobileMenu(false)}>
                    <div className="mobile-menu-drawer" onClick={(e) => e.stopPropagation()}>
                        <div className="drawer-head">
                            <div className="ct-nav-logo">
                                <span className="logo-leaf-icon">🌿</span>
                                <span className="logo-brand-text">CleanTrack <strong>AI</strong></span>
                            </div>
                            <button className="drawer-close" onClick={() => setMobileMenu(false)}>
                                <X size={22} />
                            </button>
                        </div>

                        <div className="drawer-body">
                            <div className="drawer-nav-section">
                                <button className="drawer-btn-cta" onClick={() => { setMobileMenu(false); onReportWaste(); }}>
                                    <Camera size={18} />
                                    <span>Report Waste →</span>
                                </button>

                                <button className="drawer-link-item" onClick={() => { setMobileMenu(false); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
                                    <HomeIcon size={18} />
                                    <span>Home</span>
                                </button>

                                <button className="drawer-link-item" onClick={() => { setMobileMenu(false); onMyReports(); }}>
                                    <FileText size={18} />
                                    <span>My Reports</span>
                                </button>

                                <button className="drawer-link-item" onClick={() => scrollToSection("how-it-works")}>
                                    <HelpCircle size={18} />
                                    <span>How It Works</span>
                                </button>

                                <button className="drawer-link-item" onClick={() => scrollToSection("leaderboard")}>
                                    <Trophy size={18} />
                                    <span>Leaderboard</span>
                                </button>

                                <button className="drawer-link-item" onClick={() => scrollToSection("city-impact")}>
                                    <BarChart3 size={18} />
                                    <span>City Impact</span>
                                </button>
                            </div>

                            <div className="drawer-divider-line" />

                            <div className="drawer-controls-section">
                                <ThemeToggle variant="drawer" />
                            </div>

                            {currentUser && (
                                <div className="drawer-footer-user">
                                    <div className="drawer-user-info">
                                        <strong>👤 {currentUser.name || "Citizen User"}</strong>
                                        <span>{currentUser.email || "Verified Citizen"}</span>
                                    </div>
                                    <button className="drawer-logout-action" onClick={() => { setMobileMenu(false); logout(); }}>
                                        🚪 {t("common.logout", "Logout")}
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* ============================================================
                MAIN PAGE CONTENT CONTAINER
               ============================================================ */}
            <main className="ct-main-content-flow">

                {/* ============================================================
                    2. HERO SECTION
                   ============================================================ */}
                <section className="ct-hero-section">
                    <div className="hero-grid-2col">
                        {/* LEFT COLUMN: HERO HEADLINE & ACTIONS */}
                        <div className="hero-left-content">
                            <span className="hero-pill-eyebrow">
                                <Sparkles size={13} />
                                <span>CITY WASTE INTELLIGENCE</span>
                            </span>

                            <h1 className="hero-main-heading">
                                Make Your City Cleaner,<br />
                                <span className="hero-heading-accent">One Report at a Time.</span>
                            </h1>

                            <p className="hero-subtext">
                                Report waste, let AI verify it, and track the cleanup in real-time.
                            </p>

                            <div className="hero-actions-group">
                                <button className="btn-hero-report" onClick={onReportWaste}>
                                    <Camera size={18} />
                                    <span>Report Waste →</span>
                                </button>

                                <button className="btn-hero-view-reports" onClick={onMyReports}>
                                    <FileText size={16} />
                                    <span>View My Reports →</span>
                                </button>
                            </div>

                            {/* TRUST / FEATURES ROW */}
                            <div className="hero-trust-features-row">
                                <span className="trust-item">✓ AI Verified Reports</span>
                                <span className="trust-item">✓ Real-time Tracking</span>
                                <span className="trust-item">✓ Smart Routes</span>
                            </div>
                        </div>

                        {/* RIGHT COLUMN: CITY WASTE INTELLIGENCE VISUAL CARD */}
                        <div className="hero-right-visual">
                            <div className="civic-intelligence-card">
                                <div className="intel-card-header">
                                    <div className="intel-title-wrap">
                                        <Activity size={18} className="text-green" />
                                        <strong>Civic Cleanliness Network</strong>
                                    </div>
                                    <span className="intel-live-pill">● Live AI Active</span>
                                </div>

                                <div className="intel-stats-3col">
                                    <div className="intel-stat-cell">
                                        <span className="cell-label">Total Reports</span>
                                        <strong className="cell-num">{cityImpactStats.total}</strong>
                                    </div>
                                    <div className="intel-stat-cell">
                                        <span className="cell-label">Waste Collected</span>
                                        <strong className="cell-num text-green">{cityImpactStats.collected}</strong>
                                    </div>
                                    <div className="intel-stat-cell">
                                        <span className="cell-label">Sectors Monitored</span>
                                        <strong className="cell-num text-blue">{cityImpactStats.sectorsCount}</strong>
                                    </div>
                                </div>

                                <div className="intel-preview-scene-box">
                                    <div className="scene-box-top">
                                        <span className="scene-type-tag">🗑️ Overflowing Garbage Bin</span>
                                        <span className="severity-badge-high">HIGH SEVERITY</span>
                                    </div>
                                    <p className="scene-box-desc">
                                        AI verifies detection categories & severity automatically with real-time neural vision and spatial scene analysis.
                                    </p>
                                </div>

                                <div className="intel-card-footer">
                                    <span>Verified Pipeline:</span>
                                    <strong>DUAL-ENGINE VISION AI</strong>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                {/* ============================================================
                    3. CITIZEN STATS CARD
                   ============================================================ */}
                <section className="ct-citizen-stats-section">
                    <div className="citizen-participation-card">
                        <div className="participation-header-bar">
                            <div>
                                <span className="participation-eyebrow">CITIZEN PARTICIPATION</span>
                                <h2 className="participation-greeting">
                                    Welcome back, {currentUser?.name || "Citizen"}
                                </h2>
                                <span className="participation-sub">Verified Citizen Contributor</span>
                            </div>

                            <button className="btn-new-report-inline" onClick={onReportWaste}>
                                <Camera size={16} />
                                <span>+ New Report</span>
                            </button>
                        </div>

                        <div className="participation-3stats-grid">
                            <div className="part-stat-box green-tint">
                                <div className="stat-head">
                                    <span>CleanPoints</span>
                                    <Award size={18} className="text-green" />
                                </div>
                                <strong className="stat-large-val text-green">{citizenPoints}</strong>
                                <span className="stat-helper">Community points earned</span>
                            </div>

                            <div className="part-stat-box blue-tint" onClick={onMyReports} style={{ cursor: "pointer" }}>
                                <div className="stat-head">
                                    <span>My Reports</span>
                                    <FileText size={18} className="text-blue" />
                                </div>
                                <strong className="stat-large-val text-blue">{userReports.length}</strong>
                                <span className="stat-helper">{userResolvedCount} resolved successfully</span>
                            </div>

                            <div className="part-stat-box amber-tint" onClick={() => scrollToSection("leaderboard")} style={{ cursor: "pointer" }}>
                                <div className="stat-head">
                                    <span>Community Rank</span>
                                    <Trophy size={18} className="text-amber" />
                                </div>
                                <strong className="stat-large-val text-amber">
                                    {userRankInfo.rank !== "-" ? `#${userRankInfo.rank}` : userRankInfo.rankMedal}
                                </strong>
                                <span className="stat-helper">City leaderboard position</span>
                            </div>
                        </div>
                    </div>
                </section>

                {/* ============================================================
                    4. HOW CLEANTRACK WORKS
                   ============================================================ */}
                <section className="ct-how-it-works-section" id="how-it-works">
                    <div className="section-title-centered">
                        <span className="section-pill-tag">SIMPLE 3-STEP PROCESS</span>
                        <h2 className="section-main-heading">How CleanTrack Works</h2>
                        <p className="section-subtitle">
                            From your camera to verified municipal cleanup in three clear steps.
                        </p>
                    </div>

                    <div className="steps-3cards-grid">
                        {/* STEP 1 */}
                        <div className="step-card">
                            <div className="step-bg-number">01</div>
                            <div className="step-icon-circle green">
                                <Camera size={24} />
                            </div>
                            <h3 className="step-title">1. Report</h3>
                            <p className="step-description">
                                Take or upload a photo of waste with automatic GPS coordinates attached instantly.
                            </p>
                        </div>

                        {/* STEP 2 */}
                        <div className="step-card">
                            <div className="step-bg-number">02</div>
                            <div className="step-icon-circle blue">
                                <Sparkles size={24} />
                            </div>
                            <h3 className="step-title">2. AI Verify</h3>
                            <p className="step-description">
                                Our AI analyzes the image, identifies waste categories, and assesses severity automatically.
                            </p>
                        </div>

                        {/* STEP 3 */}
                        <div className="step-card">
                            <div className="step-bg-number">03</div>
                            <div className="step-icon-circle emerald">
                                <Truck size={24} />
                            </div>
                            <h3 className="step-title">3. Track & Improve</h3>
                            <p className="step-description">
                                Municipal drivers collect the waste and track the live resolution progress across the city.
                            </p>
                        </div>
                    </div>
                </section>

                {/* ============================================================
                    5. YOUR RECENT REPORTS
                   ============================================================ */}
                <section className="ct-recent-reports-section" id="recent-reports">
                    <div className="section-title-between">
                        <div>
                            <h2 className="section-main-heading">Your Recent Reports</h2>
                            <p className="section-subtitle">
                                Track the status and AI analysis of your submitted waste reports.
                            </p>
                        </div>

                        {userReports.length > 0 && (
                            <button className="link-view-all-reports" onClick={onMyReports}>
                                View All ({userReports.length}) →
                            </button>
                        )}
                    </div>

                    {userReports.length === 0 ? (
                        <div className="empty-reports-container-card">
                            <div className="empty-cam-bubble">
                                <Camera size={28} />
                            </div>
                            <h3>No reports yet.</h3>
                            <p>Help keep your city clean by reporting the first one.</p>
                            <button className="btn-report-first" onClick={onReportWaste}>
                                <Camera size={16} />
                                <span>Report Waste</span>
                            </button>
                        </div>
                    ) : (
                        <div className="recent-reports-cards-grid">
                            {userReports.slice(0, 3).map((report) => {
                                const isVerified = report.verificationStatus === "verified" || report.verified === true;
                                const isCollected = report.status === "collected";
                                const categoryLabel = getDisplayCategory(report, t);

                                return (
                                    <div
                                        key={report.id}
                                        className="report-item-card"
                                        onClick={() => setSelectedReportModal(report)}
                                    >
                                        <div className="item-thumb-box">
                                            {report.image ? (
                                                <img src={report.image} alt={categoryLabel} loading="lazy" />
                                            ) : (
                                                <span className="thumb-emoji">🗑️</span>
                                            )}
                                        </div>

                                        <div className="item-info-block">
                                            <div className="item-headline-row">
                                                <h4 className="item-title">{categoryLabel}</h4>
                                                <span className={`item-badge-pill ${isVerified ? "verified" : isCollected ? "collected" : "pending"}`}>
                                                    {isVerified ? "✓ AI Verified" : isCollected ? "🚛 Collected" : "⏳ Pending"}
                                                </span>
                                            </div>

                                            <div className="item-meta-row">
                                                <span className="meta-id-tag">ID: {report.id}</span>
                                                <span>•</span>
                                                <span className="meta-severity-tag">{report.severity || "Medium"} Severity</span>
                                                <span>•</span>
                                                <span className="meta-date-tag">{formatDate(report.createdAt)}</span>
                                            </div>
                                        </div>

                                        <ChevronRight size={20} className="item-arrow-icon" />
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </section>

                {/* ============================================================
                    6. CLEANLINESS LEADERBOARD
                   ============================================================ */}
                <section className="ct-leaderboard-section" id="leaderboard">
                    <div className="section-title-centered">
                        <span className="section-pill-tag">COMMUNITY ENGAGEMENT</span>
                        <h2 className="section-main-heading">Cleanliness Leaderboard</h2>
                    </div>

                    {/* TIMEFRAME TABS */}
                    <div className="leaderboard-tabs-bar">
                        <button
                            className={`tab-timeframe-btn ${timeframe === "week" ? "active" : ""}`}
                            onClick={() => setTimeframe("week")}
                        >
                            This Week
                        </button>
                        <button
                            className={`tab-timeframe-btn ${timeframe === "month" ? "active" : ""}`}
                            onClick={() => setTimeframe("month")}
                        >
                            This Month
                        </button>
                        <button
                            className={`tab-timeframe-btn ${timeframe === "all" ? "active" : ""}`}
                            onClick={() => setTimeframe("all")}
                        >
                            All Time
                        </button>
                    </div>

                    {/* LOCATION / STATUS BANNER */}
                    <div className="local-area-status-banner">
                        <div className="banner-left-info">
                            <MapPin size={20} className="text-green" />
                            <div>
                                <strong>Your Local Area</strong>
                                <p>{userLocation?.area?.name || (userAreaItem ? userAreaItem.name : "Sector 12 (Central Administrative Zone)")}</p>
                            </div>
                        </div>
                        <div className="banner-right-score">
                            <span
                                className="score-clean-pill"
                                style={{
                                    color: userAreaItem?.stats?.levelObj?.color || "#16a34a",
                                    borderColor: userAreaItem?.stats?.levelObj?.color ? `${userAreaItem.stats.levelObj.color}40` : undefined,
                                }}
                            >
                                {userAreaItem?.stats?.levelObj?.emoji || "🟢"} {userAreaItem?.stats?.score ?? 94}% Clean
                            </span>
                        </div>
                    </div>

                    {/* SAFE CIVIC AWARENESS NOTICE (NO SENSITIVE ADMIN/REPORTER DATA) */}
                    {nearbyRecurringHotspot && (
                        <div style={{
                            margin: "0 0 16px",
                            padding: "10px 14px",
                            borderRadius: "10px",
                            background: "#eff6ff",
                            border: "1px solid #bfdbfe",
                            display: "flex",
                            alignItems: "center",
                            gap: "10px",
                            fontSize: "12px",
                            color: "#1e40af",
                            lineHeight: "1.4"
                        }}>
                            <span style={{ fontSize: "16px" }}>📢</span>
                            <span>
                                <strong>Civic Notice:</strong> Recurring waste reports have been noted in this sector ({nearbyRecurringHotspot.dominant_category}). Municipal inspection and priority cleanup have been dispatched.
                            </span>
                        </div>
                    )}


                    {/* 2-COLUMN DESKTOP LEADERBOARD GRID (STACKS ON MOBILE) */}
                    <div className="leaderboard-2col-grid">
                        {/* LEFT: TOP CITIZEN CONTRIBUTORS */}
                        <div className="leaderboard-col-card">
                            <div className="col-head-row">
                                <h3>🏆 Top Citizen Contributors</h3>
                                <span className="col-subtag">Points & Reports</span>
                            </div>

                            <div className="citizens-ranking-stack">
                                {communityLeaderboard.slice(0, 5).map((user) => {
                                    const isCurrentUser = Boolean(
                                        currentUser &&
                                        (user.id === currentUser.id || user.id === currentUser.uid || user.id === currentUser.email)
                                    );

                                    return (
                                        <div
                                            key={user.id}
                                            className={`citizen-rank-item ${isCurrentUser ? "is-current-citizen" : ""}`}
                                        >
                                            <span className="rank-medal-badge">{user.rankMedal}</span>
                                            <div className="rank-name-block">
                                                <strong>
                                                    {user.name} {isCurrentUser && <span className="you-indicator-pill">YOU</span>}
                                                </strong>
                                                <span className="rank-reports-count">{user.verifiedCount} verified reports</span>
                                            </div>
                                            <div className="rank-points-cell">
                                                <strong>{user.points}</strong>
                                                <span>pts</span>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        {/* RIGHT: SECTOR CLEANLINESS SCORES */}
                        <div className="leaderboard-col-card">
                            <div className="col-head-row">
                                <h3>📍 Sector Cleanliness Scores</h3>
                                <span className="col-subtag">Real-time Area Index</span>
                            </div>

                            <div className="sectors-ranking-stack">
                                {leaderboard.slice(0, 5).map((item) => (
                                    <div
                                        key={item.id}
                                        className="sector-score-item"
                                        onClick={() => setSelectedAreaModal(item)}
                                    >
                                        <div className="sector-rank-badge">{item.rankMedal}</div>
                                        <div className="sector-text-block">
                                            <strong>{item.name}</strong>
                                            <span className="sector-zone-text">{item.subtitle}</span>
                                        </div>
                                        <div className="sector-score-number-cell">
                                            <span
                                                className="score-percentage-num"
                                                style={{ color: item.stats?.levelObj?.color || "#16a34a" }}
                                            >
                                                {item.stats?.score ?? 100}%
                                            </span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </section>

                {/* ============================================================
                    7. CITY IMPACT
                   ============================================================ */}
                <section className="ct-city-impact-section" id="city-impact">
                    <div className="section-title-centered">
                        <span className="section-pill-tag">CITY WASTE INTELLIGENCE</span>
                        <h2 className="section-main-heading">Your City's Impact</h2>
                        <p className="section-subtitle">
                            Every verified report helps municipal teams identify and resolve waste problems across your city.
                        </p>
                    </div>

                    <div className="impact-4stats-grid">
                        <div className="impact-kpi-card">
                            <span className="kpi-label-text">Reports Submitted</span>
                            <strong className="kpi-large-num">{cityImpactStats.total}</strong>
                            <span className="kpi-footnote">Citizen civic reports</span>
                        </div>

                        <div className="impact-kpi-card">
                            <span className="kpi-label-text">Waste Collected</span>
                            <strong className="kpi-large-num text-green">{cityImpactStats.collected}</strong>
                            <span className="kpi-footnote">Cleaned & disposed</span>
                        </div>

                        <div className="impact-kpi-card">
                            <span className="kpi-label-text">Municipally Verified</span>
                            <strong className="kpi-large-num text-blue">{cityImpactStats.verified}</strong>
                            <span className="kpi-footnote">AI + Municipal confirmation</span>
                        </div>

                        <div className="impact-kpi-card">
                            <span className="kpi-label-text">Sectors Monitored</span>
                            <strong className="kpi-large-num text-emerald">{cityImpactStats.sectorsCount}</strong>
                            <span className="kpi-footnote">Active municipal zones</span>
                        </div>
                    </div>

                    {/* CIVIC PARTNERSHIP BANNER */}
                    <div className="civic-partnership-banner">
                        <ShieldCheck size={26} className="text-green" />
                        <div>
                            <strong>Civic Partnership in Action</strong>
                            <p>
                                Municipal teams and citizens collaborate to keep public spaces clean. Real-time GPS mapping ensures rapid route allocation for collection vehicles.
                            </p>
                        </div>
                    </div>
                </section>

                {/* ============================================================
                    8. FINAL CTA
                   ============================================================ */}
                <section className="ct-final-cta-section">
                    <div className="cta-dark-green-card">
                        <h2 className="cta-heading">
                            See waste?<br />
                            <span>Help your city.</span>
                        </h2>

                        <p className="cta-subtext">
                            Capture a photo of waste in your neighborhood. AI will detect the categories and dispatch municipal teams.
                        </p>

                        <button className="btn-cta-large-report" onClick={onReportWaste}>
                            <Camera size={20} />
                            <span>Report Waste →</span>
                        </button>
                    </div>
                </section>

            </main>

            {/* ============================================================
                9. FOOTER
               ============================================================ */}
            <footer className="ct-dark-footer">
                <div className="footer-inner-max">
                    <div className="footer-brand-col">
                        <div className="footer-logo">
                            <span>🌿</span>
                            <strong>CleanTrack <span className="text-green">AI</span></strong>
                        </div>
                        <p className="footer-desc">
                            AI-powered civic waste detection, verification, and municipal dispatch system for cleaner, smarter cities.
                        </p>
                    </div>

                    <div className="footer-links-col">
                        <button onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}>Home</button>
                        <button onClick={() => scrollToSection("how-it-works")}>How It Works</button>
                        <button onClick={() => scrollToSection("leaderboard")}>Leaderboard</button>
                        <button onClick={() => scrollToSection("city-impact")}>City Impact</button>
                        <button onClick={onMyReports}>My Reports</button>
                    </div>

                    <div className="footer-copyright-col">
                        <p>© {new Date().getFullYear()} CleanTrack AI. All rights reserved.</p>
                        <span>Civic Technology for Smart Cities</span>
                    </div>
                </div>
            </footer>

            {/* ============================================================
                MODALS FOR INTERACTIVE DRILL-DOWN (REPORT & AREA)
               ============================================================ */}
            {selectedReportModal && (
                <div className="citizen-modal-backdrop" onClick={() => setSelectedReportModal(null)}>
                    <div className="citizen-dialog-box" onClick={(e) => e.stopPropagation()}>
                        <button className="dialog-close-btn" onClick={() => setSelectedReportModal(null)} aria-label="Close">×</button>

                        {selectedReportModal.image && (
                            <div className="dialog-report-photo">
                                <img src={selectedReportModal.image} alt="Report site" />
                            </div>
                        )}

                        <div className="dialog-report-body">
                            <div className="dialog-report-top">
                                <span className="dialog-report-code">{selectedReportModal.id}</span>
                                <span className="dialog-report-severity">{selectedReportModal.severity || "Medium"}</span>
                            </div>

                            <h3 className="dialog-report-title">{getDisplayCategory(selectedReportModal, t)}</h3>

                            <div className="dialog-report-grid">
                                <div>
                                    <span className="field-label">Status</span>
                                    <strong>{selectedReportModal.verificationStatus === "verified" ? "✓ Verified" : selectedReportModal.status === "collected" ? "🚛 Collected" : "⏳ Pending"}</strong>
                                </div>
                                <div>
                                    <span className="field-label">Date</span>
                                    <strong>{formatDate(selectedReportModal.createdAt)}</strong>
                                </div>
                            </div>

                            {selectedReportModal.description && (
                                <p className="dialog-report-desc">{selectedReportModal.description}</p>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* ============================================================
                10. FIXED MOBILE BOTTOM NAVIGATION (< 768px)
               ============================================================ */}
            <nav className="ct-mobile-bottom-bar" aria-label="Mobile Navigation">
                <button
                    className="mobile-tab-btn active"
                    onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
                >
                    <HomeIcon size={20} />
                    <span>Home</span>
                </button>

                <button
                    className="mobile-tab-btn center-float-report"
                    onClick={onReportWaste}
                    aria-label="Report Waste"
                >
                    <div className="float-camera-circle">
                        <Camera size={24} />
                    </div>
                    <span className="float-camera-label">Report</span>
                </button>

                <button
                    className="mobile-tab-btn"
                    onClick={onMyReports}
                >
                    <FileText size={20} />
                    <span>Reports</span>
                </button>

                <button
                    className="mobile-tab-btn"
                    onClick={() => scrollToSection("leaderboard")}
                >
                    <Trophy size={20} />
                    <span>Rank</span>
                </button>
            </nav>

            {/* FLOATING MULTILINGUAL AI CHAT ASSISTANT */}
            <MultilingualChat />

        </div>
    );
}