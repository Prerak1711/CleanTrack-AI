import { useMemo, useState, useEffect } from "react";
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
import "./MyReports.css";

function MyReports({ onBack = () => {} }) {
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
        if (!date) return "Unknown date";

        try {
            return new Date(date).toLocaleString(
                "en-IN",
                {
                    dateStyle: "medium",
                    timeStyle: "short",
                }
            );
        } catch {
            return date;
        }
    };


    const getSeverityClass = (severity) => {
        if (severity === "High")
            return "severity-high";

        if (severity === "Medium")
            return "severity-medium";

        return "severity-low";
    };


    const getStatusText = (report) => {
        if (
            report.verificationStatus ===
            "verified"
        ) {
            return "AI Verified";
        }

        if (
            report.verificationStatus ===
            "review"
        ) {
            return "AI Review";
        }

        return "Reported";
    };


    return (
        <div className="reports-page">

            <div className="reports-container">

                {/* HEADER */}

                <button
                    className="back-button"
                    onClick={onBack}
                >
                    <ArrowLeft size={18} />
                    Back
                </button>


                <div className="reports-heading">

                    <div className="section-tag">
                        CITIZEN DASHBOARD
                    </div>

                    <h1>
                        My
                        <br />
                        <span>Reports.</span>
                    </h1>

                    <p>
                        Track the waste problems
                        you've reported and see how
                        CleanTrack AI analyzed them.
                    </p>

                </div>


                {/* STATS */}

                <div className="reports-stats">

                    <div className="stat-card">

                        <span>
                            Total Reports
                        </span>

                        <strong>
                            {reports.length}
                        </strong>

                    </div>


                    <div className="stat-card">

                        <span>
                            High Severity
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
                            Clean Points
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
                            placeholder="Search reports..."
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
                            "All",
                            "High",
                            "Medium",
                            "Low",
                        ].map((item) => (

                            <button
                                key={item}
                                className={
                                    filter === item
                                        ? "active"
                                        : ""
                                }
                                onClick={() =>
                                    setFilter(item)
                                }
                            >
                                {item}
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
                            No reports found
                        </h2>

                        <p>
                            {reports.length === 0
                                ? "Your submitted waste reports will appear here."
                                : "Try changing your search or filter."}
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
                                                    report.severity
                                                }
                                            </span>

                                        </div>


                                        <h3>
                                            {
                                                report.category ||
                                                "Unknown Waste"
                                            }
                                        </h3>


                                        <p>
                                            {
                                                report.description ||
                                                "No description provided."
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
                                                        ✓ Verified (+10 CleanPoints)
                                                    </span>
                                                ) : report.verificationStatus === "rejected" ? (
                                                    <span style={{ color: "#dc2626", background: "#fef2f2", border: "1px solid #fecaca", padding: "2px 8px", borderRadius: "12px" }}>
                                                        ✕ Rejected (0 CleanPoints)
                                                    </span>
                                                ) : (
                                                    <span style={{ color: "#d97706", background: "#fffbeb", border: "1px solid #fef3c7", padding: "2px 8px", borderRadius: "12px" }}>
                                                        ⏳ Pending Verification (0 pts)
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
                                AI REPORT
                            </div>


                            <h2>
                                {
                                    selectedReport.category ||
                                    "Waste Report"
                                }
                            </h2>


                            {/* SEVERITY */}

                            <div className="modal-severity">

                                <span>
                                    AI Severity
                                </span>

                                <strong
                                    className={
                                        getSeverityClass(
                                            selectedReport.severity
                                        )
                                    }
                                >
                                    {
                                        selectedReport.severity
                                    }
                                </strong>

                            </div>


                            {/* DETAILS */}

                            <div className="modal-details">

                                <div>
                                    <span>
                                        Report ID
                                    </span>

                                    <strong>
                                        {
                                            selectedReport.id
                                        }
                                    </strong>
                                </div>


                                <div>
                                    <span>
                                        Status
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
                                        Date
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
                                        Clean Points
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
                                            Captured Location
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
                                    Description
                                </span>

                                <p>
                                    {
                                        selectedReport.description ||
                                        "No description provided."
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