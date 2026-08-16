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
} from "lucide-react";

import { getAllReports, isReportOwner } from "../utils/reportStorage";
import { generateAreaLeaderboard, getAreaFromCoordinates } from "../utils/areaUtils";
import {
    getCitizenPoints,
    getVerifiedReportCount,
    getCleanPointsLeaderboard,
} from "../utils/pointsSystem";
import { useAuth } from "../context/AuthContext";
import MultilingualChat from "../components/MultilingualChat";
import "./home.css";

function Home({
    onReportWaste = () => {},
    onMyReports = () => {},
}) {
    const { currentUser, logout } = useAuth();
    const [mobileMenu, setMobileMenu] = useState(false);
    const [reports, setReports] = useState(() => getAllReports());
    const [timeframe, setTimeframe] = useState("week"); // "week" | "month" | "all"
    const [userLocation, setUserLocation] = useState(null);
    const [selectedAreaModal, setSelectedAreaModal] = useState(null);
    const [selectedReportModal, setSelectedReportModal] = useState(null);

    // --------------------------------------------------
    // LIVE PERIODIC SYNC (3 seconds & Storage Event)
    // --------------------------------------------------
    useEffect(() => {
        const updateData = () => {
            setReports(getAllReports());
        };

        window.addEventListener("storage", updateData);
        window.addEventListener("cleantrack_reports_updated", updateData);
        const interval = setInterval(updateData, 3000);

        return () => {
            window.removeEventListener("storage", updateData);
            window.removeEventListener("cleantrack_reports_updated", updateData);
            clearInterval(interval);
        };
    }, []);

    // --------------------------------------------------
    // BROWSER GEOLOCATION FOR USER AREA HIGHLIGHT
    // --------------------------------------------------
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

    // Area Cleanliness Leaderboard & Most Improved
    const { leaderboard, mostImproved } = useMemo(() => {
        return generateAreaLeaderboard(reports, timeframe);
    }, [reports, timeframe]);

    // User's Local Area match
    const userAreaItem = useMemo(() => {
        if (!userLocation?.area) return null;
        return leaderboard.find((item) => item.id === userLocation.area.id) || null;
    }, [userLocation, leaderboard]);

    // CleanPoints & Real User Data
    const citizenPoints = useMemo(() => getCitizenPoints(currentUser, reports), [currentUser, reports]);
    const verifiedCount = useMemo(() => getVerifiedReportCount(currentUser, reports), [currentUser, reports]);
    const communityLeaderboard = useMemo(() => getCleanPointsLeaderboard(reports), [reports]);

    // User's Own Reports (Strictly scoped to logged in citizen)
    const userReports = useMemo(() => {
        if (!Array.isArray(reports) || !currentUser) return [];
        return reports.filter((r) => isReportOwner(r, currentUser));
    }, [reports, currentUser]);

    // User's Rank Medal in community leaderboard
    const userRankInfo = useMemo(() => {
        if (!currentUser) return { rankMedal: "🌟", rank: "-" };
        const found = communityLeaderboard.find(
            (u) => u.id === currentUser.id || u.id === currentUser.uid || u.id === currentUser.email
        );
        return found ? { rankMedal: found.rankMedal, rank: found.rank } : { rankMedal: "🎖️", rank: "-" };
    }, [currentUser, communityLeaderboard]);

    // City-Wide Real Impact Metrics
    const cityImpactStats = useMemo(() => {
        const total = reports.length;
        const collected = reports.filter((r) => r.status === "collected" || r.status === "verified" || r.verificationStatus === "verified").length;
        const verified = reports.filter((r) => r.verificationStatus === "verified").length;
        const pending = reports.filter((r) => r.verificationStatus === "pending" || !r.verificationStatus).length;
        return { total, collected, verified, pending };
    }, [reports]);

    // Helper to format date
    const formatDate = (dateStr) => {
        if (!dateStr) return "Recent";
        try {
            return new Date(dateStr).toLocaleDateString("en-IN", {
                month: "short",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit",
            });
        } catch {
            return "Recent";
        }
    };

    return (
        <div className="app citizen-app">

            {/* ============================================================
                MOBILE DRAWER OVERLAY & DRAWER
               ============================================================ */}
            {mobileMenu && (
                <div
                    className="mobile-drawer-overlay"
                    onClick={() => setMobileMenu(false)}
                />
            )}

            <aside className={`mobile-drawer ${mobileMenu ? "open" : ""}`} aria-label="Mobile Navigation">
                <div className="mobile-drawer-header">
                    <div className="logo">
                        <div className="logo-icon">
                            <Recycle size={20} />
                        </div>
                        <div>
                            <span className="logo-name">CleanTrack</span>
                            <span className="logo-ai">AI</span>
                        </div>
                    </div>
                    <button
                        className="drawer-close-btn"
                        onClick={() => setMobileMenu(false)}
                        aria-label="Close menu"
                    >
                        <X size={22} />
                    </button>
                </div>

                <div className="mobile-drawer-body">
                    <nav className="mobile-drawer-nav">
                        <a
                            href="#hero"
                            className="drawer-link"
                            onClick={() => {
                                setMobileMenu(false);
                                window.scrollTo({ top: 0, behavior: "smooth" });
                            }}
                        >
                            <HomeIcon size={18} />
                            Home
                        </a>

                        <button
                            className="drawer-link-btn drawer-primary-link"
                            onClick={() => {
                                setMobileMenu(false);
                                onReportWaste();
                            }}
                        >
                            <Camera size={18} />
                            📷 Report Waste
                        </button>

                        <button
                            className="drawer-link-btn"
                            onClick={() => {
                                setMobileMenu(false);
                                onMyReports();
                            }}
                        >
                            <FileText size={18} />
                            📋 My Reports
                        </button>

                        <a
                            href="#leaderboard"
                            className="drawer-link"
                            onClick={() => setMobileMenu(false)}
                        >
                            <Trophy size={18} />
                            🏆 Leaderboard
                        </a>

                        <a
                            href="#how-it-works"
                            className="drawer-link"
                            onClick={() => setMobileMenu(false)}
                        >
                            <Sparkles size={18} />
                            ⚙️ How It Works
                        </a>

                        <a
                            href="#city-impact"
                            className="drawer-link"
                            onClick={() => setMobileMenu(false)}
                        >
                            <BarChart3 size={18} />
                            📊 City Impact
                        </a>
                    </nav>

                    <div className="mobile-drawer-divider" />

                    {currentUser && (
                        <div className="mobile-drawer-user">
                            <div className="drawer-user-pill">
                                👤 {currentUser.name || "User"}
                                <span className="drawer-role-tag">
                                    {currentUser.role ? currentUser.role.toUpperCase() : "CITIZEN"}
                                </span>
                            </div>

                            <div className="drawer-user-actions">
                                <button
                                    className="drawer-action-btn switch-btn"
                                    onClick={() => {
                                        setMobileMenu(false);
                                        logout();
                                        window.location.href = "/login";
                                    }}
                                >
                                    🔄 Switch Role
                                </button>
                                <button
                                    className="drawer-action-btn logout-btn"
                                    onClick={() => {
                                        setMobileMenu(false);
                                        logout();
                                    }}
                                >
                                    🚪 Logout
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </aside>

            {/* ============================================================
                TOP NAVBAR (DESKTOP & MOBILE HEADER)
               ============================================================ */}
            <header className="navbar">
                <div className="nav-container">

                    <a href="#hero" className="logo" onClick={(e) => { e.preventDefault(); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
                        <div className="logo-icon">
                            <Recycle size={22} />
                        </div>
                        <div>
                            <span className="logo-name">CleanTrack</span>
                            <span className="logo-ai">AI</span>
                        </div>
                    </a>

                    {/* DESKTOP NAVIGATION */}
                    <nav className="nav-links desktop-nav">
                        <a href="#hero" onClick={(e) => { e.preventDefault(); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
                            Home
                        </a>

                        <a href="#how-it-works">
                            How It Works
                        </a>

                        <a href="#leaderboard">
                            Leaderboard
                        </a>

                        <a href="#city-impact">
                            City Impact
                        </a>

                        <button
                            className="nav-secondary-btn"
                            onClick={onMyReports}
                        >
                            <FileText size={15} />
                            My Reports
                        </button>

                        <button
                            className="nav-report desktop-only-btn"
                            onClick={onReportWaste}
                        >
                            <Camera size={16} />
                            Report Waste
                            <ArrowRight size={15} />
                        </button>

                        {/* USER PROFILE & ACTIONS */}
                        {currentUser && (
                            <div className="nav-user-cluster">
                                <span className="nav-user-badge">
                                    👤 {currentUser.name || "Citizen"}
                                </span>
                                <button
                                    className="nav-pill-btn switch-pill"
                                    onClick={() => {
                                        logout();
                                        window.location.href = "/login";
                                    }}
                                    title="Switch Role"
                                >
                                    Switch Role
                                </button>
                                <button
                                    className="nav-pill-btn logout-pill"
                                    onClick={logout}
                                    title="Sign Out"
                                >
                                    Logout
                                </button>
                            </div>
                        )}
                    </nav>

                    {/* MOBILE MENU TOGGLE */}
                    <button
                        className="menu-button"
                        onClick={() => setMobileMenu(!mobileMenu)}
                        aria-label="Toggle Navigation Menu"
                    >
                        {mobileMenu ? <X size={24} /> : <Menu size={24} />}
                    </button>

                </div>
            </header>

            {/* ============================================================
                MAIN CITIZEN CONTENT JOURNEY
               ============================================================ */}
            <main id="main-content">

                {/* ============================================================
                    SECTION 1 — HERO ("What is CleanTrack AI?")
                   ============================================================ */}
                <section id="hero" className="hero-section">
                    <div className="hero-container">

                        <div className="hero-content">

                            <div className="hero-eyebrow">
                                <Sparkles size={14} />
                                <span>CITY WASTE INTELLIGENCE</span>
                            </div>

                            <h1 className="hero-headline">
                                Make Your City Cleaner,
                                <br />
                                <span className="hero-highlight">One Report at a Time.</span>
                            </h1>

                            <p className="hero-description">
                                Report waste, let AI verify it, and track the cleanup in real-time.
                            </p>

                            {/* PRIMARY ACTION — SINGLE PROMINENT HERO CTA */}
                            <div className="hero-actions">
                                <button
                                    className="primary-hero-cta"
                                    onClick={onReportWaste}
                                    id="hero-report-waste-btn"
                                >
                                    <Camera size={20} />
                                    <span>📷 Report Waste</span>
                                    <ArrowRight size={18} />
                                </button>

                                <button
                                    className="secondary-hero-btn"
                                    onClick={onMyReports}
                                    id="hero-my-reports-btn"
                                >
                                    <FileText size={17} />
                                    <span>View My Reports</span>
                                    <ChevronRight size={16} />
                                </button>
                            </div>

                            {/* TRUST INDICATORS */}
                            <div className="hero-trust-bar">
                                <div className="trust-badge">
                                    <CheckCircle2 size={16} className="trust-icon" />
                                    <span>AI Verified Reports</span>
                                </div>
                                <div className="trust-badge">
                                    <CheckCircle2 size={16} className="trust-icon" />
                                    <span>Real-time Tracking</span>
                                </div>
                                <div className="trust-badge">
                                    <CheckCircle2 size={16} className="trust-icon" />
                                    <span>Smart Routes</span>
                                </div>
                            </div>

                        </div>

                        {/* DESKTOP HERO VISUAL / LIVE CITY OVERVIEW */}
                        <div className="hero-visual">
                            <div className="dashboard-preview-card">
                                <div className="preview-card-header">
                                    <div className="window-controls">
                                        <span className="dot red"></span>
                                        <span className="dot yellow"></span>
                                        <span className="dot green"></span>
                                    </div>
                                    <div className="preview-header-title">
                                        City Waste Intelligence
                                    </div>
                                    <div className="live-status-pill">
                                        <span className="pulse-dot"></span>
                                        LIVE
                                    </div>
                                </div>

                                <div className="preview-card-body">
                                    <div className="preview-overview-row">
                                        <div>
                                            <span className="preview-micro-label">MUNICIPAL OVERVIEW</span>
                                            <h4 className="preview-city-title">Civic Cleanliness Network</h4>
                                        </div>
                                    </div>

                                    <div className="preview-stats-grid">
                                        <div className="preview-stat-box">
                                            <div className="stat-icon-wrap green">
                                                <Recycle size={18} />
                                            </div>
                                            <div>
                                                <strong className="stat-value">{reports.length}</strong>
                                                <span className="stat-label">Total Reports</span>
                                            </div>
                                        </div>

                                        <div className="preview-stat-box">
                                            <div className="stat-icon-wrap blue">
                                                <Truck size={18} />
                                            </div>
                                            <div>
                                                <strong className="stat-value">{cityImpactStats.collected}</strong>
                                                <span className="stat-label">Collected</span>
                                            </div>
                                        </div>

                                        <div className="preview-stat-box">
                                            <div className="stat-icon-wrap amber">
                                                <MapPin size={18} />
                                            </div>
                                            <div>
                                                <strong className="stat-value">5</strong>
                                                <span className="stat-label">Sectors Monitored</span>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="preview-card-footer">
                                        <ShieldCheck size={14} />
                                        <span>AI verifies detection categories & severity automatically</span>
                                    </div>
                                </div>
                            </div>
                        </div>

                    </div>
                </section>


                {/* ============================================================
                    SECTION 2 — USER PROGRESS ("What have I achieved?")
                   ============================================================ */}
                <section id="user-progress" className="citizen-progress-section">
                    <div className="section-container">

                        <div className="user-progress-card">
                            <div className="user-progress-header">
                                <div className="user-info-left">
                                    <div className="user-avatar-circle">
                                        👤
                                    </div>
                                    <div>
                                        <div className="user-welcome-label">CITIZEN PARTICIPATION</div>
                                        <h3 className="user-welcome-name">
                                            Welcome back, {currentUser?.name || "Citizen"}
                                        </h3>
                                        <span className="user-role-badge">
                                            🛡️ Verified Citizen Contributor
                                        </span>
                                    </div>
                                </div>

                                <div className="user-quick-cta">
                                    <button className="progress-report-btn" onClick={onReportWaste}>
                                        <Camera size={16} />
                                        <span>New Report</span>
                                    </button>
                                </div>
                            </div>

                            <div className="user-metrics-row">
                                <div className="user-metric-tile highlight-green">
                                    <div className="metric-top">
                                        <span className="metric-label">⭐ CLEANPOINTS</span>
                                        <Award size={18} className="metric-icon" />
                                    </div>
                                    <div className="metric-value-wrap">
                                        <strong className="metric-value">{citizenPoints}</strong>
                                        <span className="metric-unit">pts</span>
                                    </div>
                                    <p className="metric-hint">
                                        +10 CleanPoints per verified report
                                    </p>
                                </div>

                                <div className="user-metric-tile">
                                    <div className="metric-top">
                                        <span className="metric-label">📋 MY REPORTS</span>
                                        <FileText size={18} className="metric-icon text-blue" />
                                    </div>
                                    <div className="metric-value-wrap">
                                        <strong className="metric-value">{userReports.length}</strong>
                                        <span className="metric-unit">submitted</span>
                                    </div>
                                    <p className="metric-hint">
                                        {verifiedCount} municipally verified
                                    </p>
                                </div>

                                <div className="user-metric-tile">
                                    <div className="metric-top">
                                        <span className="metric-label">🏆 COMMUNITY RANK</span>
                                        <Trophy size={18} className="metric-icon text-amber" />
                                    </div>
                                    <div className="metric-value-wrap">
                                        <strong className="metric-value">{userRankInfo.rankMedal}</strong>
                                        <span className="metric-unit">Position</span>
                                    </div>
                                    <p className="metric-hint">
                                        Based on verified contributions
                                    </p>
                                </div>
                            </div>
                        </div>

                    </div>
                </section>


                {/* ============================================================
                    SECTION 3 — HOW IT WORKS ("How does it work?")
                   ============================================================ */}
                <section id="how-it-works" className="how-it-works-section">
                    <div className="section-container">

                        <div className="section-heading-center">
                            <span className="section-eyebrow">SIMPLE 3-STEP PROCESS</span>
                            <h2 className="section-title">How CleanTrack Works</h2>
                            <p className="section-subtitle">
                                From your camera to verified municipal cleanup in three clear steps.
                            </p>
                        </div>

                        <div className="steps-grid-3">
                            <div className="step-card">
                                <div className="step-badge-number">1</div>
                                <div className="step-icon-wrap">
                                    <Camera size={26} />
                                </div>
                                <h3 className="step-title">1. Report</h3>
                                <p className="step-text">
                                    Take or upload a photo of waste with automatic GPS coordinates.
                                </p>
                            </div>

                            <div className="step-card">
                                <div className="step-badge-number">2</div>
                                <div className="step-icon-wrap">
                                    <Sparkles size={26} />
                                </div>
                                <h3 className="step-title">2. AI Verify</h3>
                                <p className="step-text">
                                    Our AI analyzes the image, identifies waste categories, and assesses severity.
                                </p>
                            </div>

                            <div className="step-card">
                                <div className="step-badge-number">3</div>
                                <div className="step-icon-wrap">
                                    <Truck size={26} />
                                </div>
                                <h3 className="step-title">3. Track & Improve</h3>
                                <p className="step-text">
                                    Municipal drivers collect the waste and you track the live resolution progress.
                                </p>
                            </div>
                        </div>

                    </div>
                </section>


                {/* ============================================================
                    SECTION 4 — YOUR RECENT REPORTS ("What happened to my reports?")
                   ============================================================ */}
                <section id="recent-reports" className="recent-reports-section">
                    <div className="section-container">

                        <div className="section-heading-flex">
                            <div>
                                <span className="section-eyebrow">ACTIVITY LOG</span>
                                <h2 className="section-title">Your Recent Reports</h2>
                                <p className="section-subtitle">
                                    Track the status and AI analysis of your submitted waste reports.
                                </p>
                            </div>

                            {userReports.length > 0 && (
                                <button className="view-all-reports-btn" onClick={onMyReports}>
                                    <span>View All ({userReports.length})</span>
                                    <ArrowRight size={16} />
                                </button>
                            )}
                        </div>

                        {userReports.length === 0 ? (
                            /* USEFUL EMPTY STATE */
                            <div className="reports-empty-card">
                                <div className="empty-icon-bubble">
                                    <Camera size={32} />
                                </div>
                                <h3>No reports yet.</h3>
                                <p>Help keep your city clean by reporting the first one.</p>
                                <button className="primary-hero-cta" onClick={onReportWaste} style={{ marginTop: "16px" }}>
                                    <Camera size={18} />
                                    <span>📷 Report Waste</span>
                                </button>
                            </div>
                        ) : (
                            /* COMPACT RECENT REPORT CARDS */
                            <div className="recent-reports-grid">
                                {userReports.slice(0, 3).map((report) => {
                                    const isVerified = report.verificationStatus === "verified";
                                    const isCollected = report.status === "collected";

                                    return (
                                        <div
                                            key={report.id}
                                            className="recent-report-card"
                                            onClick={() => setSelectedReportModal(report)}
                                        >
                                            <div className="report-card-thumb">
                                                {report.image ? (
                                                    <img src={report.image} alt={report.category || "Waste report"} />
                                                ) : (
                                                    <div className="no-thumb-placeholder">
                                                        <Recycle size={24} />
                                                    </div>
                                                )}
                                                <span className={`severity-tag ${report.severity ? report.severity.toLowerCase() : "low"}`}>
                                                    {report.severity || "Low"}
                                                </span>
                                            </div>

                                            <div className="report-card-info">
                                                <div className="report-card-id-row">
                                                    <span className="report-id-text">{report.id}</span>
                                                    <span className="report-date-text">
                                                        <Clock size={12} />
                                                        {formatDate(report.createdAt)}
                                                    </span>
                                                </div>

                                                <h4 className="report-category-name">
                                                    {report.category || "Waste Spot"}
                                                </h4>

                                                <div className="report-status-badge-wrap">
                                                    {isVerified ? (
                                                        <span className="status-pill verified">
                                                            <CheckCircle2 size={13} />
                                                            AI Verified (+10 pts)
                                                        </span>
                                                    ) : isCollected ? (
                                                        <span className="status-pill collected">
                                                            <Truck size={13} />
                                                            Waste Collected
                                                        </span>
                                                    ) : (
                                                        <span className="status-pill pending">
                                                            <Clock size={13} />
                                                            Pending Verification
                                                        </span>
                                                    )}
                                                </div>

                                                <div className="report-card-action-row">
                                                    <span className="view-link-text">
                                                        View Report Details <ArrowRight size={14} />
                                                    </span>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}

                    </div>
                </section>


                {/* ============================================================
                    SECTION 5 — LEADERBOARD ("How am I doing compared to others?")
                   ============================================================ */}
                <section id="leaderboard" className="citizen-leaderboard-section">
                    <div className="section-container">

                        <div className="section-heading-center">
                            <span className="section-eyebrow">COMMUNITY ENGAGEMENT</span>
                            <h2 className="section-title">Cleanliness Leaderboard</h2>
                            <p className="section-subtitle">
                                See how citizens and city sectors are contributing to a cleaner city.
                            </p>

                            {/* TIMEFRAME SELECTOR */}
                            <div className="timeframe-switch-bar">
                                <button
                                    className={`timeframe-switch-btn ${timeframe === "week" ? "active" : ""}`}
                                    onClick={() => setTimeframe("week")}
                                >
                                    This Week
                                </button>
                                <button
                                    className={`timeframe-switch-btn ${timeframe === "month" ? "active" : ""}`}
                                    onClick={() => setTimeframe("month")}
                                >
                                    This Month
                                </button>
                                <button
                                    className={`timeframe-switch-btn ${timeframe === "all" ? "active" : ""}`}
                                    onClick={() => setTimeframe("all")}
                                >
                                    All Time
                                </button>
                            </div>
                        </div>

                        {/* USER'S AREA HIGHLIGHT IF GEOLOCATION DETECTED */}
                        {userAreaItem && (
                            <div className="user-area-spotlight-card">
                                <div className="spotlight-left">
                                    <MapPin size={22} className="text-green" />
                                    <div>
                                        <span className="spotlight-label">📍 YOUR LOCAL AREA</span>
                                        <h4 className="spotlight-name">{userAreaItem.name} ({userAreaItem.subtitle})</h4>
                                    </div>
                                </div>
                                <div className="spotlight-right">
                                    <span className="spotlight-score">{userAreaItem.stats.score}% Clean</span>
                                    <span className="spotlight-emoji">{userAreaItem.stats.levelObj.emoji}</span>
                                </div>
                            </div>
                        )}

                        <div className="leaderboard-dual-grid">

                            {/* TOP CITIZENS CLEANPOINTS PREVIEW */}
                            <div className="leaderboard-box">
                                <div className="box-header">
                                    <div className="box-header-title">
                                        <Trophy size={18} className="text-amber" />
                                        <h3>Top Citizen Contributors</h3>
                                    </div>
                                    <span className="box-header-badge">Points Ranking</span>
                                </div>

                                <div className="citizen-ranking-list">
                                    {communityLeaderboard.slice(0, 4).map((user) => {
                                        const isCurrentUser = Boolean(
                                            currentUser &&
                                            (user.id === currentUser.id || user.id === currentUser.uid || user.id === currentUser.email)
                                        );

                                        return (
                                            <div
                                                key={user.id}
                                                className={`citizen-rank-row ${isCurrentUser ? "is-current-user" : ""}`}
                                            >
                                                <div className="rank-medal">{user.rankMedal}</div>
                                                <div className="rank-user-info">
                                                    <strong className="rank-user-name">
                                                        {user.name} {isCurrentUser && <span className="you-pill">You</span>}
                                                    </strong>
                                                    <span className="rank-user-reports">
                                                        {user.verifiedCount} verified reports
                                                    </span>
                                                </div>
                                                <div className="rank-points">
                                                    <strong>{user.points}</strong>
                                                    <span>pts</span>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* SECTOR CLEANLINESS RANKINGS */}
                            <div className="leaderboard-box">
                                <div className="box-header">
                                    <div className="box-header-title">
                                        <MapPin size={18} className="text-green" />
                                        <h3>Sector Cleanliness Scores</h3>
                                    </div>
                                    <span className="box-header-badge">Area Health</span>
                                </div>

                                <div className="sector-ranking-list">
                                    {leaderboard.slice(0, 4).map((item) => (
                                        <div
                                            key={item.id}
                                            className="sector-rank-row"
                                            onClick={() => setSelectedAreaModal(item)}
                                        >
                                            <div className="sector-rank-badge">{item.rankMedal}</div>
                                            <div className="sector-info">
                                                <strong className="sector-name">{item.name}</strong>
                                                <span className="sector-subtitle">{item.subtitle}</span>
                                            </div>
                                            <div className="sector-score-block">
                                                <span
                                                    className="sector-score-num"
                                                    style={{ color: item.stats?.levelObj?.color || "#16a34a" }}
                                                >
                                                    {item.stats?.score ?? 100}%
                                                </span>
                                                <span className="sector-status-pill">
                                                    {item.stats?.levelObj?.emoji || "🟢"} {item.stats?.levelObj?.level || "Clean"}
                                                </span>
                                            </div>
                                            <ChevronRight size={16} className="sector-arrow" />
                                        </div>
                                    ))}
                                </div>
                            </div>

                        </div>

                        {/* MOST IMPROVED AREA SPOTLIGHT IF AVAILABLE */}
                        {mostImproved && (
                            <div className="most-improved-strip">
                                <div className="improved-badge-tag">
                                    <Flame size={14} />
                                    <span>MOST IMPROVED SECTOR</span>
                                </div>
                                <div className="improved-details">
                                    <div>
                                        <h4>🔥 {mostImproved.name} ({mostImproved.subtitle})</h4>
                                        <p>Rapid municipal clearance & active citizen reporting</p>
                                    </div>
                                    <div className="improved-trend-pill">
                                        <span>Trend</span>
                                        <strong>{mostImproved.trendText}</strong>
                                    </div>
                                </div>
                            </div>
                        )}

                        <div className="civic-trust-footer">
                            <ShieldCheck size={16} />
                            <span>Scores and CleanPoints are computed transparently from municipally verified waste clearance.</span>
                        </div>

                    </div>
                </section>


                {/* ============================================================
                    SECTION 6 — CITY IMPACT ("Is this actually helping my city?")
                   ============================================================ */}
                <section id="city-impact" className="city-impact-section">
                    <div className="section-container">

                        <div className="section-heading-center">
                            <span className="section-eyebrow">CITY WASTE INTELLIGENCE</span>
                            <h2 className="section-title">Your City's Impact</h2>
                            <p className="section-subtitle">
                                Every verified report helps municipal teams identify and resolve waste problems across your city.
                            </p>
                        </div>

                        <div className="impact-stats-grid">
                            <div className="impact-stat-card">
                                <div className="impact-card-icon green">
                                    <Recycle size={24} />
                                </div>
                                <strong className="impact-stat-number">{cityImpactStats.total}</strong>
                                <span className="impact-stat-title">Reports Submitted</span>
                                <p className="impact-stat-desc">Citizen waste reports logged into the AI network</p>
                            </div>

                            <div className="impact-stat-card">
                                <div className="impact-card-icon blue">
                                    <Truck size={24} />
                                </div>
                                <strong className="impact-stat-number">{cityImpactStats.collected}</strong>
                                <span className="impact-stat-title">Waste Collected</span>
                                <p className="impact-stat-desc">Cleared by municipal collection drivers</p>
                            </div>

                            <div className="impact-stat-card">
                                <div className="impact-card-icon amber">
                                    <CheckCircle2 size={24} />
                                </div>
                                <strong className="impact-stat-number">{cityImpactStats.verified}</strong>
                                <span className="impact-stat-title">Municipally Verified</span>
                                <p className="impact-stat-desc">Confirmed clean by municipal authority</p>
                            </div>

                            <div className="impact-stat-card">
                                <div className="impact-card-icon purple">
                                    <MapPin size={24} />
                                </div>
                                <strong className="impact-stat-number">5</strong>
                                <span className="impact-stat-title">Sectors Monitored</span>
                                <p className="impact-stat-desc">Active municipal coverage zones</p>
                            </div>
                        </div>

                        <div className="impact-statement-banner">
                            <div className="statement-icon">
                                <ShieldCheck size={28} />
                            </div>
                            <div className="statement-text">
                                <h4>Civic Partnership in Action</h4>
                                <p>
                                    When citizens report waste, CleanTrack AI optimizes driver collection routes and alerts municipal supervisors, reducing clearing time and improving urban cleanliness.
                                </p>
                            </div>
                        </div>

                    </div>
                </section>


                {/* ============================================================
                    SECTION 7 — FINAL CTA ("What should I do next?")
                   ============================================================ */}
                <section className="final-cta-section">
                    <div className="section-container">
                        <div className="final-cta-card">
                            <div className="cta-icon-wrap">
                                <Recycle size={32} />
                            </div>

                            <h2 className="cta-headline">
                                See waste?
                                <br />
                                <span>Help your city.</span>
                            </h2>

                            <p className="cta-subtext">
                                Capture a photo of waste in your neighborhood. AI will detect the categories and dispatch municipal teams.
                            </p>

                            {/* SECOND AND FINAL REPORT WASTE CTA ON THE PAGE */}
                            <button
                                className="primary-hero-cta final-cta-btn"
                                onClick={onReportWaste}
                                id="footer-report-waste-btn"
                            >
                                <Camera size={20} />
                                <span>📷 Report Waste</span>
                                <ArrowRight size={18} />
                            </button>
                        </div>
                    </div>
                </section>

            </main>

            {/* ============================================================
                FOOTER
               ============================================================ */}
            <footer className="citizen-footer">
                <div className="footer-container">
                    <div className="footer-brand">
                        <div className="logo">
                            <div className="logo-icon">
                                <Recycle size={20} />
                            </div>
                            <div>
                                <span className="logo-name">CleanTrack</span>
                                <span className="logo-ai">AI</span>
                            </div>
                        </div>
                        <p className="footer-tagline">City Waste Intelligence & AI Verification.</p>
                    </div>

                    <div className="footer-meta">
                        <span>© 2026 CleanTrack AI. All rights reserved.</span>
                    </div>
                </div>
            </footer>

            {/* ============================================================
                MOBILE BOTTOM NAVIGATION (APP-LIKE EXPERIENCE)
               ============================================================ */}
            <nav className="mobile-bottom-nav" aria-label="Mobile Quick Navigation">
                <a
                    href="#hero"
                    className="bottom-nav-item"
                    onClick={(e) => {
                        e.preventDefault();
                        window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                >
                    <HomeIcon size={20} />
                    <span>Home</span>
                </a>

                <button
                    className="bottom-nav-item bottom-report-action"
                    onClick={onReportWaste}
                    aria-label="Report Waste"
                >
                    <div className="bottom-report-circle">
                        <Camera size={22} />
                    </div>
                    <span className="bottom-report-label">Report</span>
                </button>

                <button
                    className="bottom-nav-item"
                    onClick={onMyReports}
                >
                    <FileText size={20} />
                    <span>Reports</span>
                </button>

                <a
                    href="#leaderboard"
                    className="bottom-nav-item"
                >
                    <Trophy size={20} />
                    <span>Ranking</span>
                </a>
            </nav>

            {/* ============================================================
                AREA DETAILS MODAL
               ============================================================ */}
            {selectedAreaModal && (
                <div className="citizen-modal-overlay" onClick={() => setSelectedAreaModal(null)}>
                    <div className="citizen-area-modal" onClick={(e) => e.stopPropagation()}>
                        <button className="modal-close-btn" onClick={() => setSelectedAreaModal(null)} aria-label="Close modal">×</button>

                        <div className="modal-header-area">
                            <span className="modal-eyebrow">SECTOR INTELLIGENCE</span>
                            <h3>{selectedAreaModal.name}</h3>
                            <p>{selectedAreaModal.subtitle}</p>
                        </div>

                        <div
                            className="modal-score-hero"
                            style={{
                                background: selectedAreaModal.stats?.levelObj?.badgeBg || "#f0fdf4",
                                color: selectedAreaModal.stats?.levelObj?.color || "#16a34a",
                            }}
                        >
                            <div>
                                <span style={{ fontSize: "12px", textTransform: "uppercase", fontWeight: "700" }}>
                                    Cleanliness Score
                                </span>
                                <br />
                                <strong>{selectedAreaModal.stats?.score ?? 100}%</strong>
                            </div>
                            <span style={{ fontSize: "32px" }}>{selectedAreaModal.stats?.levelObj?.emoji || "🟢"}</span>
                        </div>

                        <div className="modal-metrics-grid">
                            <div className="modal-metric-card">
                                <span>Leaderboard Rank</span>
                                <strong>{selectedAreaModal.rankMedal} Position</strong>
                            </div>
                            <div className="modal-metric-card">
                                <span>Verified Reports</span>
                                <strong>{selectedAreaModal.stats.verifiedCount} Reports</strong>
                            </div>
                            <div className="modal-metric-card">
                                <span>High Severity</span>
                                <strong style={{ color: "#dc2626" }}>{selectedAreaModal.stats.highCount} Reports</strong>
                            </div>
                            <div className="modal-metric-card">
                                <span>Medium Severity</span>
                                <strong style={{ color: "#d97706" }}>{selectedAreaModal.stats.mediumCount} Reports</strong>
                            </div>
                            <div className="modal-metric-card">
                                <span>Low Severity</span>
                                <strong style={{ color: "#16a34a" }}>{selectedAreaModal.stats.lowCount} Reports</strong>
                            </div>
                            <div className="modal-metric-card">
                                <span>Collection Rate</span>
                                <strong>{selectedAreaModal.stats.collectionRate}%</strong>
                            </div>
                        </div>

                        <div style={{ textAlign: "center", fontSize: "13px", color: "#64748b", marginTop: "12px" }}>
                            Trend: <strong style={{ color: "#0f172a" }}>{selectedAreaModal.trendText}</strong>
                        </div>
                    </div>
                </div>
            )}

            {/* ============================================================
                REPORT DETAILS MODAL (FOR RECENT REPORTS)
               ============================================================ */}
            {selectedReportModal && (
                <div className="citizen-modal-overlay" onClick={() => setSelectedReportModal(null)}>
                    <div className="citizen-area-modal report-inspect-modal" onClick={(e) => e.stopPropagation()}>
                        <button className="modal-close-btn" onClick={() => setSelectedReportModal(null)} aria-label="Close modal">×</button>

                        {selectedReportModal.image && (
                            <div className="modal-report-image-wrap">
                                <img src={selectedReportModal.image} alt={selectedReportModal.category || "Waste"} />
                            </div>
                        )}

                        <div className="modal-header-area">
                            <div className="modal-tag-row">
                                <span className="modal-eyebrow">{selectedReportModal.id}</span>
                                <span className={`severity-pill ${selectedReportModal.severity ? selectedReportModal.severity.toLowerCase() : "low"}`}>
                                    {selectedReportModal.severity || "Low"} Severity
                                </span>
                            </div>
                            <h3>{selectedReportModal.category || "Waste Report"}</h3>
                            <p>{selectedReportModal.description || "No description provided."}</p>
                        </div>

                        <div className="modal-metrics-grid">
                            <div className="modal-metric-card">
                                <span>Status</span>
                                <strong>
                                    {selectedReportModal.verificationStatus === "verified"
                                        ? "AI Verified (10 pts)"
                                        : selectedReportModal.status === "collected"
                                        ? "Collected"
                                        : "Pending Verification"}
                                </strong>
                            </div>
                            <div className="modal-metric-card">
                                <span>Date Reported</span>
                                <strong>{formatDate(selectedReportModal.createdAt)}</strong>
                            </div>
                            {selectedReportModal.location && (
                                <div className="modal-metric-card" style={{ gridColumn: "span 2" }}>
                                    <span>GPS Location</span>
                                    <strong>
                                        {Number(selectedReportModal.location.latitude).toFixed(4)}, {Number(selectedReportModal.location.longitude).toFixed(4)}
                                    </strong>
                                </div>
                            )}
                        </div>

                        <div style={{ display: "flex", gap: "10px", marginTop: "16px" }}>
                            <button
                                className="primary-hero-cta"
                                style={{ width: "100%", justifyContent: "center" }}
                                onClick={() => {
                                    setSelectedReportModal(null);
                                    onMyReports();
                                }}
                            >
                                <span>Open Full My Reports</span>
                                <ArrowRight size={16} />
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* MULTILINGUAL AI CHAT ASSISTANT */}
            <MultilingualChat />

        </div>
    );
}

export default Home;