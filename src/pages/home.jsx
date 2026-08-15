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
    Info,
} from "lucide-react";

import { getAllReports } from "../utils/reportStorage";
import { generateAreaLeaderboard, getAreaFromCoordinates } from "../utils/areaUtils";
import {
    getCitizenPoints,
    getVerifiedReportCount,
    getCitizenPointHistory,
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

    // --------------------------------------------------
    // LIVE PERIODIC SYNC (3 seconds & Storage Event)
    // --------------------------------------------------
    useEffect(() => {
        const updateData = () => {
            setReports(getAllReports());
        };

        window.addEventListener("storage", updateData);
        const interval = setInterval(updateData, 3000);

        return () => {
            window.removeEventListener("storage", updateData);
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

    // Generate Cleanliness Competition Leaderboard & Most Improved Area
    const { leaderboard, mostImproved } = useMemo(() => {
        return generateAreaLeaderboard(reports, timeframe);
    }, [reports, timeframe]);

    // Attach real-time score to user location area if found
    const userAreaItem = useMemo(() => {
        if (!userLocation?.area) return null;
        return leaderboard.find((item) => item.id === userLocation.area.id) || null;
    }, [userLocation, leaderboard]);

    // CleanPoints Calculation
    const citizenPoints = useMemo(() => getCitizenPoints(currentUser?.id, reports), [currentUser, reports]);
    const verifiedCount = useMemo(() => getVerifiedReportCount(currentUser?.id, reports), [currentUser, reports]);
    const pointHistory = useMemo(() => getCitizenPointHistory(currentUser?.id, reports), [currentUser, reports]);
    const communityLeaderboard = useMemo(() => getCleanPointsLeaderboard(reports), [reports]);

    return (
        <div className="app">

            {/* MOBILE DRAWER OVERLAY */}
            {mobileMenu && (
                <div
                    className="mobile-drawer-overlay"
                    onClick={() => setMobileMenu(false)}
                />
            )}

            {/* MOBILE DRAWER NAVIGATION */}
            <div className={`mobile-drawer ${mobileMenu ? "open" : ""}`}>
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
                    <div className="mobile-drawer-nav">
                        <a
                            href="#competition"
                            className="drawer-link"
                            onClick={() => setMobileMenu(false)}
                        >
                            🏆 Leaderboard
                        </a>

                        <a
                            href="#features"
                            className="drawer-link"
                            onClick={() => setMobileMenu(false)}
                        >
                            ✨ Features
                        </a>

                        <a
                            href="#how-it-works"
                            className="drawer-link"
                            onClick={() => setMobileMenu(false)}
                        >
                            ⚙️ How It Works
                        </a>

                        <button
                            className="drawer-link-btn"
                            onClick={() => {
                                setMobileMenu(false);
                                onMyReports();
                            }}
                        >
                            📋 My Reports
                        </button>
                    </div>

                    <div className="mobile-drawer-divider" />

                    {currentUser && (
                        <div className="mobile-drawer-user">
                            <div className="drawer-user-pill">
                                👤 {currentUser.name || "User"} · {currentUser.role ? (currentUser.role.charAt(0).toUpperCase() + currentUser.role.slice(1)) : "Citizen"}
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
            </div>

            {/* NAVBAR */}
            <header className="navbar">
                <div className="nav-container">

                    <div className="logo">
                        <div className="logo-icon">
                            <Recycle size={22} />
                        </div>

                        <div>
                            <span className="logo-name">
                                CleanTrack
                            </span>

                            <span className="logo-ai">
                                AI
                            </span>
                        </div>
                    </div>

                    {/* DESKTOP NAVIGATION LINKS */}
                    <nav className="nav-links desktop-nav">

                        <a href="#competition">
                            🏆 Leaderboard
                        </a>

                        <a href="#features">
                            Features
                        </a>

                        <a href="#how-it-works">
                            How It Works
                        </a>

                        {/* MY REPORTS */}
                        <button
                            className="nav-login"
                            onClick={onMyReports}
                        >
                            My Reports
                        </button>

                        {/* REPORT WASTE */}
                        <button
                            className="nav-report desktop-only-btn"
                            onClick={onReportWaste}
                        >
                            Report Waste
                            <ArrowRight size={16} />
                        </button>

                        {/* USER PROFILE & LOGOUT */}
                        {currentUser && (
                            <div style={{ display: "flex", alignItems: "center", gap: "10px", marginLeft: "10px" }}>
                                <span style={{ fontSize: "12px", fontWeight: "700", color: "#166534", background: "#dcfce7", border: "1px solid #bbf7d0", padding: "5px 12px", borderRadius: "20px" }}>
                                    👤 {currentUser.name}
                                </span>
                                <button
                                    onClick={() => {
                                        logout();
                                        window.location.href = "/login";
                                    }}
                                    style={{ padding: "6px 14px", borderRadius: "20px", background: "#e0f2fe", border: "1px solid #bae6fd", color: "#0369a1", fontSize: "12px", fontWeight: "700", cursor: "pointer" }}
                                >
                                    Switch Role
                                </button>
                                <button
                                    onClick={logout}
                                    style={{ padding: "6px 14px", borderRadius: "20px", background: "#f1f5f9", border: "1px solid #cbd5e1", color: "#334155", fontSize: "12px", fontWeight: "700", cursor: "pointer" }}
                                >
                                    Logout
                                </button>
                            </div>
                        )}

                    </nav>

                    <button
                        className="menu-button"
                        onClick={() => setMobileMenu(!mobileMenu)}
                        aria-label="Toggle Navigation Menu"
                    >
                        {mobileMenu ? <X size={22} /> : <Menu size={22} />}
                    </button>

                </div>
            </header>


            {/* HERO */}
            <main>

                <section className="hero">
                    <div className="hero-container">

                        <div className="hero-content">

                            <div className="hero-badge">
                                <Sparkles size={15} />
                                CITY WASTE INTELLIGENCE
                            </div>

                            <h1>
                                Smarter Waste
                                <br />
                                <span>
                                    Management
                                </span>
                            </h1>

                            <p className="hero-description">
                                AI-powered waste reporting and real-time city cleanliness tracking.
                            </p>

                            <div className="hero-buttons">

                                <button
                                    className="primary-button hero-main-cta"
                                    onClick={onReportWaste}
                                >
                                    <Camera size={19} />
                                    📷 Report Waste →
                                </button>

                                <a
                                    href="#competition"
                                    className="secondary-button hero-leaderboard-cta"
                                    style={{ textDecoration: "none" }}
                                >
                                    <Trophy size={18} />
                                    🏆 View Cleanliness Leaderboard →
                                </a>

                            </div>

                            <div className="hero-trust">

                                <div className="trust-item">
                                    <CheckCircle2 size={17} />
                                    AI Verified Reports
                                </div>

                                <div className="trust-item">
                                    <CheckCircle2 size={17} />
                                    Real-time Tracking
                                </div>

                                <div className="trust-item">
                                    <CheckCircle2 size={17} />
                                    Smart Routes
                                </div>

                            </div>

                        </div>


                        {/* DASHBOARD PREVIEW */}
                        <div className="hero-visual">

                            <div className="dashboard-window">

                                <div className="window-header">

                                    <div className="window-dots">
                                        <span></span>
                                        <span></span>
                                        <span></span>
                                    </div>

                                    <div className="window-title">
                                        City Waste Intelligence
                                    </div>

                                </div>


                                <div className="mini-dashboard">

                                    <div className="dashboard-top">

                                        <div>
                                            <p className="small-label">
                                                CITY OVERVIEW
                                            </p>

                                            <h3>
                                                Waste Management
                                            </h3>
                                        </div>

                                        <div className="status-pill">
                                            <span></span>
                                            Live
                                        </div>

                                    </div>


                                    <div className="stats-grid">

                                        <div className="mini-stat">

                                            <div className="stat-icon green">
                                                <Recycle size={18} />
                                            </div>

                                            <div>
                                                <strong>
                                                    {reports.length}
                                                </strong>

                                                <span>
                                                    Reports
                                                </span>
                                            </div>

                                        </div>


                                        <div className="mini-stat">

                                            <div className="stat-icon blue">
                                                <Truck size={18} />
                                            </div>

                                            <div>
                                                <strong>
                                                    1
                                                </strong>

                                                <span>
                                                    Vehicles
                                                </span>
                                            </div>

                                        </div>


                                        <div className="mini-stat">

                                            <div className="stat-icon orange">
                                                <MapPin size={18} />
                                            </div>

                                            <div>
                                                <strong>
                                                    5
                                                </strong>

                                                <span>
                                                    Sectors
                                                </span>
                                            </div>

                                        </div>

                                    </div>

                                </div>

                            </div>

                        </div>

                    </div>
                </section>


                {/* ==========================================================================
                    🏆 CITIZEN CLEANPOINTS REWARDS & COMMUNITY LEADERBOARD
                   ========================================================================== */}
                <section className="cleanpoints-rewards-section" style={{ padding: "40px 20px", background: "#f8fafc", borderBottom: "1px solid #e2e8f0" }}>
                    <div style={{ maxWidth: "1100px", margin: "0 auto" }}>
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "20px", marginBottom: "30px" }}>

                            {/* TOTAL CLEANPOINTS CARD */}
                            <div style={{ background: "linear-gradient(135deg, #15803d 0%, #16a34a 100%)", color: "#ffffff", padding: "24px", borderRadius: "20px", boxShadow: "0 10px 25px rgba(22, 163, 74, 0.25)" }}>
                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                                    <span style={{ fontSize: "12px", textTransform: "uppercase", fontWeight: "800", letterSpacing: "1px", background: "rgba(255,255,255,0.2)", padding: "4px 10px", borderRadius: "12px" }}>
                                        🏆 CleanPoints Rewards
                                    </span>
                                    <span style={{ fontSize: "20px" }}>🌟</span>
                                </div>

                                <div style={{ margin: "20px 0 10px" }}>
                                    <span style={{ fontSize: "46px", fontWeight: "900", lineHeight: "1" }}>{citizenPoints}</span>
                                    <span style={{ fontSize: "16px", fontWeight: "700", marginLeft: "6px" }}>pts</span>
                                </div>

                                <p style={{ fontSize: "13px", opacity: 0.9, margin: 0, lineHeight: "1.4" }}>
                                    +10 CleanPoints awarded for every municipally verified waste report.
                                </p>

                                <div style={{ display: "flex", gap: "16px", marginTop: "16px", paddingTop: "14px", borderTop: "1px solid rgba(255,255,255,0.2)", fontSize: "12px" }}>
                                    <div>
                                        Verified Reports: <strong>{verifiedCount}</strong>
                                    </div>
                                    <div>
                                        Points Earned: <strong>{citizenPoints} pts</strong>
                                    </div>
                                </div>
                            </div>

                            {/* CLEANPOINTS REWARD EXPLANATION & HISTORY */}
                            <div style={{ background: "#ffffff", padding: "24px", borderRadius: "20px", border: "1px solid #e2e8f0", boxShadow: "0 4px 12px rgba(0,0,0,0.03)" }}>
                                <h3 style={{ fontSize: "16px", fontWeight: "800", color: "#0f172a", margin: "0 0 12px" }}>
                                    📜 Point History Log
                                </h3>

                                {pointHistory.length === 0 ? (
                                    <p style={{ fontSize: "13px", color: "#64748b", margin: 0, lineHeight: "1.5" }}>
                                        No verified reports yet. Submit a report and once verified by municipal staff, you earn <strong>+10 CleanPoints</strong>!
                                    </p>
                                ) : (
                                    <div style={{ display: "flex", flexDirection: "column", gap: "10px", maxHeight: "150px", overflowY: "auto" }}>
                                        {pointHistory.map((item) => (
                                            <div key={item.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "#f8fafc", padding: "8px 12px", borderRadius: "10px", border: "1px solid #f1f5f9" }}>
                                                <div>
                                                    <strong style={{ fontSize: "12.5px", color: "#166534", display: "block" }}>{item.title}</strong>
                                                    <span style={{ fontSize: "11px", color: "#64748b" }}>{item.date}</span>
                                                </div>
                                                <span style={{ fontSize: "13px", fontWeight: "800", color: "#16a34a", background: "#dcfce7", padding: "2px 8px", borderRadius: "10px" }}>
                                                    {item.points}
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                        </div>

                        {/* COMMUNITY CLEANPOINTS LEADERBOARD */}
                        <div style={{ background: "#ffffff", padding: "24px", borderRadius: "20px", border: "1px solid #e2e8f0" }}>
                            <div style={{ marginBottom: "16px" }}>
                                <span style={{ fontSize: "11px", textTransform: "uppercase", fontWeight: "800", color: "#16a34a", letterSpacing: "0.5px" }}>
                                    CITIZEN COMMUNITY RANKINGS
                                </span>
                                <h3 style={{ fontSize: "18px", fontWeight: "800", color: "#0f172a", margin: "4px 0 0" }}>
                                    🏆 Community CleanPoints Leaderboard
                                </h3>
                            </div>

                            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "12px" }}>
                                {communityLeaderboard.slice(0, 5).map((user) => (
                                    <div key={user.id} style={{ display: "flex", alignItems: "center", gap: "12px", background: user.id === currentUser?.id ? "#f0fdf4" : "#f8fafc", padding: "10px 14px", borderRadius: "14px", border: user.id === currentUser?.id ? "1.5px solid #86efac" : "1px solid #e2e8f0" }}>
                                        <span style={{ fontSize: "18px" }}>{user.rankMedal}</span>
                                        <div style={{ flex: 1 }}>
                                            <strong style={{ fontSize: "13.5px", color: "#0f172a", display: "block" }}>{user.name}</strong>
                                            <span style={{ fontSize: "11.5px", color: "#64748b" }}>{user.verifiedCount} verified reports</span>
                                        </div>
                                        <strong style={{ fontSize: "14px", color: "#16a34a" }}>{user.points} pts</strong>
                                    </div>
                                ))}
                            </div>
                        </div>

                    </div>
                </section>


                {/* ==========================================================================
                    🏆 PUBLIC CITIZEN CLEANLINESS COMPETITION SECTION
                   ========================================================================== */}
                <section id="competition" className="citizen-competition-section">
                    <div className="competition-container">

                        {/* HEADER BLOCK */}
                        <div className="competition-header-block">
                            <div className="competition-title-pill">
                                <Trophy size={16} />
                                CIVIC CLEANLINESS COMPETITION
                            </div>
                            <h2>🏆 Cleanliness Competition</h2>
                            <p>See how your area is performing based on municipally verified waste clearance.</p>

                            {/* TIMEFRAME FILTERS */}
                            <div className="citizen-timeframe-bar">
                                <button
                                    className={`timeframe-pill-btn ${timeframe === "week" ? "active" : ""}`}
                                    onClick={() => setTimeframe("week")}
                                >
                                    This Week
                                </button>
                                <button
                                    className={`timeframe-pill-btn ${timeframe === "month" ? "active" : ""}`}
                                    onClick={() => setTimeframe("month")}
                                >
                                    This Month
                                </button>
                                <button
                                    className={`timeframe-pill-btn ${timeframe === "all" ? "active" : ""}`}
                                    onClick={() => setTimeframe("all")}
                                >
                                    All Time
                                </button>
                            </div>
                        </div>


                        {/* CURRENT USER'S AREA HIGHLIGHT */}
                        {userAreaItem ? (
                            <div className="user-area-banner">
                                <div className="user-area-left">
                                    <MapPin size={22} style={{ color: "#16a34a" }} />
                                    <div>
                                        <span className="user-area-label">📍 YOUR AREA</span>
                                        <h4 className="user-area-name">{userAreaItem.name} ({userAreaItem.subtitle})</h4>
                                    </div>
                                </div>
                                <div className="user-area-score">
                                    <span>{userAreaItem.stats.score}% Clean</span>
                                    <span>{userAreaItem.stats.levelObj.emoji}</span>
                                </div>
                            </div>
                        ) : (
                            <div className="user-area-banner location-disabled">
                                <MapPin size={18} />
                                <span>Enable location to see your area's ranking.</span>
                            </div>
                        )}


                        {/* MOST IMPROVED AREA SPOTLIGHT */}
                        {mostImproved && (
                            <div className="most-improved-banner">
                                <div className="improved-label">
                                    <Flame size={15} />
                                    MOST IMPROVED AREA
                                </div>
                                <div className="improved-flex">
                                    <div className="improved-title">
                                        <h3>🔥 {mostImproved.name}</h3>
                                        <p>{mostImproved.subtitle}</p>
                                    </div>
                                    <div className="improved-stat-pill">
                                        <span>Improvement Trend</span>
                                        <strong>{mostImproved.trendText}</strong>
                                    </div>
                                </div>
                            </div>
                        )}


                        {/* LEADERBOARD CARDS LIST */}
                        <div className="leaderboard-cards-list">
                            {leaderboard.map((item) => (
                                <div
                                    key={item.id}
                                    className={`leaderboard-row-card rank-${item.rank}`}
                                    onClick={() => setSelectedAreaModal(item)}
                                >
                                    <div className="rank-left">
                                        <div className="rank-medal-badge">
                                            {item.rankMedal}
                                        </div>
                                        <div className="zone-title-block">
                                            <h4>{item.name}</h4>
                                            <p>{item.subtitle}</p>
                                        </div>
                                    </div>

                                    <div className="rank-right">
                                        <div className="score-display-block">
                                            <div className="score-number" style={{ color: item.stats?.levelObj?.color || "#16a34a" }}>
                                                {item.stats?.score ?? 100}%
                                            </div>
                                            <div className="score-status-text" style={{ color: item.stats?.levelObj?.color || "#16a34a" }}>
                                                {item.stats?.levelObj?.emoji || "🟢"} {item.stats?.levelObj?.level || "Clean"}
                                            </div>
                                        </div>
                                        <div className="view-details-arrow">
                                            <ChevronRight size={18} />
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>


                        {/* CIVIC TRUST FOOTER STATEMENT */}
                        <div className="civic-trust-note">
                            <ShieldCheck size={16} />
                            <span>Cleanliness scores are based on waste reports verified through the municipal collection process.</span>
                        </div>

                    </div>
                </section>


                {/* AREA DETAILS MODAL */}
                {selectedAreaModal && (
                    <div className="citizen-modal-overlay" onClick={() => setSelectedAreaModal(null)}>
                        <div className="citizen-area-modal" onClick={(e) => e.stopPropagation()}>
                            <button className="modal-close-btn" onClick={() => setSelectedAreaModal(null)}>×</button>

                            <div className="modal-header-area">
                                <h3>AREA: {selectedAreaModal.name}</h3>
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


                {/* FEATURES SECTION */}
                <section id="features" className="features-section">
                    <div className="section-header">
                        <p className="small-label">POWERFUL FEATURES</p>
                        <h2>Designed for Modern Cities</h2>
                    </div>

                    <div className="features-grid">
                        <FeatureCard
                            icon={<Camera size={22} />}
                            number="01"
                            title="Instant Waste Reporting"
                            description="Take a photo and let AI automatically detect waste categories and severity."
                            onClick={onReportWaste}
                        />

                        <FeatureCard
                            icon={<Truck size={22} />}
                            number="02"
                            title="Driver Route Optimization"
                            description="AI prioritized collection routes based on waste severity and road proximity."
                        />

                        <FeatureCard
                            icon={<MapPin size={22} />}
                            number="03"
                            title="Admin Fleet Dispatch"
                            description="Live vehicle tracking and municipal verification authority."
                        />
                    </div>
                </section>


                {/* HOW IT WORKS */}
                <section id="how-it-works" className="how-section">
                    <div className="section-header">
                        <p className="small-label">SIMPLE PROCESS</p>
                        <h2>How CleanTrack Works</h2>
                    </div>

                    <div className="steps-container">
                        <Step
                            number="01"
                            title="Citizen Reports"
                            text="Citizens capture a photo of waste with GPS location."
                        />

                        <div className="step-line"></div>

                        <Step
                            number="02"
                            title="AI Analysis"
                            text="YOLO model detects waste and assigns severity level."
                        />

                        <div className="step-line"></div>

                        <Step
                            number="03"
                            title="Driver Collects"
                            text="Drivers receive optimized routes to pick up waste."
                        />

                        <div className="step-line"></div>

                        <Step
                            number="04"
                            title="Municipal Verification"
                            text="Municipal verification confirms clearance and updates public rankings."
                        />
                    </div>
                </section>


                {/* CTA */}
                <section className="cta-section">
                    <div className="cta-content">
                        <div className="cta-icon">
                            <Recycle size={28} />
                        </div>

                        <h2>
                            Let's build a
                            <br />
                            <span>cleaner city together.</span>
                        </h2>

                        <p>
                            Every report helps us understand the city better and make waste collection smarter.
                        </p>

                        <button
                            className="primary-button"
                            onClick={onReportWaste}
                        >
                            <Camera size={19} />
                            Report Waste
                            <ArrowRight size={17} />
                        </button>
                    </div>
                </section>

            </main>


            {/* FOOTER */}
            <footer>
                <div className="footer-container">
                    <div className="logo">
                        <div className="logo-icon">
                            <Recycle size={20} />
                        </div>
                        <div>
                            <span className="logo-name">CleanTrack</span>
                            <span className="logo-ai">AI</span>
                        </div>
                    </div>
                    <p>Smart technology for cleaner cities.</p>
                    <span className="footer-copy">© 2026 CleanTrack AI</span>
                </div>
            </footer>

            {/* MULTILINGUAL AI CHAT ASSISTANT */}
            <MultilingualChat />

        </div>
    );
}


/* FEATURE CARD HELPER */
function FeatureCard({
    icon,
    number,
    title,
    description,
    onClick,
}) {
    return (
        <div
            className="feature-card"
            onClick={onClick}
            style={onClick ? { cursor: "pointer" } : undefined}
        >
            <div className="feature-top">
                <div className="feature-icon">{icon}</div>
                <span>{number}</span>
            </div>
            <h3>{title}</h3>
            <p>{description}</p>
            <div className="feature-arrow">
                <ArrowRight size={17} />
            </div>
        </div>
    );
}


/* STEP HELPER */
function Step({
    number,
    title,
    text,
}) {
    return (
        <div className="step">
            <div className="step-number">{number}</div>
            <h3>{title}</h3>
            <p>{text}</p>
        </div>
    );
}

export default Home;