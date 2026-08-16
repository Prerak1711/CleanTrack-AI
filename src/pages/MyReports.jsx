import { useMemo, useState, useEffect } from "react";
import { useTranslation } from "react-i18next";
import {
    ArrowLeft,
    CalendarDays,
    ChevronRight,
    MapPin,
    Search,
    Sparkles,
    X,
} from "lucide-react";
import { getUserReports } from "../utils/reportStorage";
import { useAuth } from "../context/AuthContext";
import { formatLocalizedDateTime } from "../i18n";
import ThemeToggle from "../components/ThemeToggle";
import "./MyReports.css";

function MyReports({ onBack = () => {} }) {
    const { t, i18n } = useTranslation();
    const { currentUser } = useAuth();
    const [filter, setFilter] = useState("All");
    const [search, setSearch] = useState("");
    const [selectedReport, setSelectedReport] = useState(null);
    const [storageTick, setStorageTick] = useState(0);

    // Live storage sync
    useEffect(() => {
        const handleSync = () => setStorageTick((prev) => prev + 1);
        window.addEventListener("storage", handleSync);
        window.addEventListener("cleantrack_reports_updated", handleSync);
        const interval = setInterval(handleSync, 3000);

        return () => {
            window.removeEventListener("storage", handleSync);
            window.removeEventListener("cleantrack_reports_updated", handleSync);
            clearInterval(interval);
        };
    }, []);

    const reports = useMemo(() => {
        try {
            if (!currentUser) return [];
            return getUserReports(currentUser) || [];
        } catch (error) {
            console.error(
                "Unable to load reports:",
                error
            );

            return [];
        }
    }, [currentUser, selectedReport, storageTick]);


    const filteredReports = reports.filter(
        (report) => {

            const matchesFilter =
                filter === "All" ||
                report.severity === filter;

            const searchText =
                search.toLowerCase().trim();

            const matchesSearch =
                !searchText ||
                report.id
                    ?.toLowerCase()
                    .includes(searchText) ||
                report.category
                    ?.toLowerCase()
                    .includes(searchText) ||
                report.description
                    ?.toLowerCase()
                    .includes(searchText);

            return (
                matchesFilter &&
                matchesSearch
            );
        }
    );


    const formatDate = (date) => {
        if (!date) return t("common.recent");
        return formatLocalizedDateTime(date, i18n.language) || String(date);
    };


    const getSeverityClass = (severity) => {
        if (severity === "High")
            return "severity-high";

        if (severity === "Medium")
            return "severity-medium";

        return "severity-low";
    };


    const getStatusText = (report) => {
        if (report.verificationStatus === "verified")
            return `✓ ${t("status.verified", "Verified")}`;
        if (report.verificationStatus === "rejected")
            return `✕ ${t("status.rejected", "Rejected")}`;
        if (report.status === "collected")
            return `🚛 ${t("status.collected", "Collected")}`;
        return `⏳ ${t("status.pending", "Pending")}`;
    };


    return (
        <div className="reports-page">

            <div className="reports-container">

                {/* TOP BAR WITH BACK AND THEME TOGGLE */}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
                    <button
                        className="back-button"
                        onClick={onBack}
                        style={{ margin: 0 }}
                    >
                        <ArrowLeft size={18} />
                        Back
                    </button>
                    <ThemeToggle variant="compact" />
                </div>


                <div className="reports-heading">

                    <div className="section-tag">
                        {t("myReports.tag", "CITIZEN DASHBOARD")}
                    </div>

                    <h1>
                        {t("myReports.title", "My")}
                        <br />
                        <span>{t("myReports.titleHighlight", "Reports.")}</span>
                    </h1>

                    <p>
                        {t("myReports.subtitle", "Track the waste problems you've reported and see how CleanTrack AI analyzed them.")}
                    </p>

                </div>


                {/* STATS */}

                <div className="reports-stats">

                    <div className="stat-card">

                        <span>
                            {t("myReports.totalReports", "Total Reports")}
                        </span>

                        <strong>
                            {reports.length}
                        </strong>

                    </div>


                    <div className="stat-card">

                        <span>
                            {t("myReports.highSeverity", "High Severity")}
                        </span>

                        <strong>
                            {
                                reports.filter(
                                    (r) =>
                                        r.severity ===
                                        "High"
                                ).length
                            }
                        </strong>

                    </div>


                    <div className="stat-card">

                        <span>
                            {t("common.cleanPoints", "CleanPoints")}
                        </span>

                        <strong>
                            {reports.reduce(
                                (
                                    total,
                                    report
                                ) =>
                                    total +
                                    Number(
                                        report.cleanPoints ||
                                        0
                                    ),
                                0
                            )}
                        </strong>

                    </div>

                </div>


                {/* SEARCH */}

                <div className="reports-toolbar">

                    <div className="search-box">

                        <Search
                            size={17}
                        />

                        <input
                            type="text"
                            placeholder={t("myReports.searchPlaceholder", "Search by category or ID...")}
                            value={search}
                            onChange={(event) =>
                                setSearch(
                                    event.target.value
                                )
                            }
                        />

                    </div>


                    <div className="filter-buttons">

                        {[
                            { key: "All", label: t("myReports.filterAll", "All") },
                            { key: "High", label: t("status.high", "High Severity") },
                            { key: "Medium", label: t("status.medium", "Medium Severity") },
                            { key: "Low", label: t("status.low", "Low Severity") },
                        ].map((item) => (

                            <button
                                key={item.key}
                                className={
                                    filter === item.key
                                        ? "active"
                                        : ""
                                }
                                onClick={() =>
                                    setFilter(item.key)
                                }
                            >
                                {item.label}
                            </button>

                        ))}

                    </div>

                </div>


                {/* REPORT LIST */}

                {filteredReports.length === 0 ? (

                    <div className="empty-reports">

                        <div className="empty-icon">
                            <Sparkles
                                size={28}
                            />
                        </div>

                        <h2>
                            {t("myReports.noReportsFound", "No reports found")}
                        </h2>

                        <p>
                            {reports.length === 0
                                ? t("myReports.emptyPrompt", "You haven't reported any waste yet. Start by reporting waste in your area.")
                                : t("myReports.emptySearch", "No reports match your current search criteria.")}
                        </p>

                    </div>

                ) : (

                    <div className="reports-list">

                        {filteredReports.map(
                            (report) => (

                                <button
                                    className="report-card"
                                    key={report.id}
                                    onClick={() =>
                                        setSelectedReport(
                                            report
                                        )
                                    }
                                >

                                    {/* PHOTO */}

                                    <div className="report-card-image">

                                        {report.image ? (

                                            <img
                                                src={
                                                    report.image
                                                }
                                                alt={
                                                    report.category ||
                                                    "Waste report"
                                                }
                                            />

                                        ) : (

                                            <div className="no-image">
                                                <Sparkles
                                                    size={22}
                                                />
                                            </div>

                                        )}

                                    </div>


                                    {/* CONTENT */}

                                    <div className="report-card-content">

                                        <div className="report-card-top">

                                            <span>
                                                {
                                                    report.id
                                                }
                                            </span>

                                            <span
                                                className={
                                                    getSeverityClass(
                                                        report.severity
                                                    )
                                                }
                                            >
                                                {
                                                    t(`status.${report.severity?.toLowerCase() || "low"}`)
                                                }
                                            </span>

                                        </div>


                                        <h3>
                                            {
                                                t(`categories.${report.category}`, report.category || t("categories.Mixed Waste"))
                                            }
                                        </h3>


                                        <p>
                                            {
                                                report.description ||
                                                t("myReports.noDescription")
                                            }
                                        </p>


                                        <div className="report-card-meta">

                                            <span>

                                                <CalendarDays
                                                    size={14}
                                                />

                                                {
                                                    formatDate(
                                                        report.createdAt
                                                    )
                                                }

                                            </span>

                                            <span style={{ fontWeight: "700" }}>
                                                {report.verificationStatus === "verified" ? (
                                                    <span style={{ color: "#16a34a", background: "#f0fdf4", border: "1px solid #bbf7d0", padding: "2px 8px", borderRadius: "12px" }}>
                                                        ✓ {t("status.verified")} (+10 {t("common.cleanPoints")})
                                                    </span>
                                                ) : report.verificationStatus === "rejected" ? (
                                                    <span style={{ color: "#dc2626", background: "#fef2f2", border: "1px solid #fecaca", padding: "2px 8px", borderRadius: "12px" }}>
                                                        ✕ {t("status.rejected")} (0 {t("common.cleanPoints")})
                                                    </span>
                                                ) : (
                                                    <span style={{ color: "#d97706", background: "#fffbeb", border: "1px solid #fef3c7", padding: "2px 8px", borderRadius: "12px" }}>
                                                        ⏳ {t("status.pending")} (0 pts)
                                                    </span>
                                                )}
                                            </span>

                                        </div>

                                    </div>


                                    <ChevronRight
                                        className="report-card-arrow"
                                        size={20}
                                    />

                                </button>

                            )
                        )}

                    </div>

                )}

            </div>


            {/* ================================================= */}
            {/* REPORT DETAILS MODAL */}
            {/* ================================================= */}

            {selectedReport && (

                <div
                    className="report-modal-backdrop"
                    onClick={() =>
                        setSelectedReport(null)
                    }
                >

                    <div
                        className="report-modal"
                        onClick={(event) =>
                            event.stopPropagation()
                        }
                    >

                        <button
                            className="modal-close"
                            onClick={() =>
                                setSelectedReport(
                                    null
                                )
                            }
                        >
                            <X size={20} />
                        </button>


                        {/* IMAGE */}

                        {selectedReport.image && (

                            <div className="modal-image">

                                <img
                                    src={
                                        selectedReport.image
                                    }
                                    alt="Reported waste"
                                />

                            </div>

                        )}


                        <div className="modal-content">

                            <div className="section-tag">
                                {t("myReports.modalTag", "REPORT DETAILS")}
                            </div>


                            <h2>
                                {
                                    t(`categories.${selectedReport.category}`, selectedReport.category || t("categories.Mixed Waste", "Mixed Waste"))
                                }
                            </h2>


                            {/* SEVERITY */}

                            <div className="modal-severity">

                                <span>
                                    {t("myReports.aiSeverity", "AI Assessed Severity")}
                                </span>

                                <strong
                                    className={
                                        getSeverityClass(
                                            selectedReport.severity
                                        )
                                    }
                                >
                                    {
                                        t(`status.${selectedReport.severity?.toLowerCase() || "low"}`, selectedReport.severity || "Low")
                                    }
                                </strong>

                            </div>


                            {/* DETAILS */}

                            <div className="modal-details">

                                <div>
                                    <span>
                                        {t("myReports.reportId", "Report ID")}
                                    </span>

                                    <strong>
                                        {
                                            selectedReport.id
                                        }
                                    </strong>
                                </div>


                                <div>
                                    <span>
                                        {t("myReports.status", "Status")}
                                    </span>

                                    <strong>
                                        {
                                            getStatusText(
                                                selectedReport
                                            )
                                        }
                                    </strong>
                                </div>


                                <div>
                                    <span>
                                        {t("myReports.date", "Date")}
                                    </span>

                                    <strong>
                                        {
                                            formatDate(
                                                selectedReport.createdAt
                                            )
                                        }
                                    </strong>
                                </div>


                                <div>
                                    <span>
                                        {t("common.cleanPoints", "CleanPoints")}
                                    </span>

                                    <strong>
                                        +
                                        {
                                            selectedReport.cleanPoints ||
                                            0
                                        }
                                    </strong>
                                </div>

                            </div>


                            {/* LOCATION */}

                            {selectedReport.location && (

                                <div className="modal-location">

                                    <div>
                                        <MapPin
                                            size={18}
                                        />

                                        <strong>
                                            {t("myReports.capturedLocation", "Captured GPS Location")}
                                        </strong>
                                    </div>


                                    <span>

                                        {
                                            selectedReport
                                                .location
                                                .latitude
                                        }

                                        ,

                                        {" "}

                                        {
                                            selectedReport
                                                .location
                                                .longitude
                                        }

                                    </span>

                                </div>

                            )}


                            {/* DESCRIPTION */}

                            <div className="modal-description">

                                <span>
                                    {t("myReports.description", "Description")}
                                </span>

                                <p>
                                    {
                                        selectedReport.description ||
                                        t("myReports.noDescription", "No additional description provided.")
                                    }
                                </p>

                            </div>

                        </div>

                    </div>

                </div>

            )}

        </div>
    );
}

export default MyReports;