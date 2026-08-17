import React, { useEffect, useMemo } from "react";
import { MapContainer, TileLayer, Marker, Popup, Polyline, Circle, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

// Fix default leaflet marker asset URLs
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
    iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
    iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
    shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
});

// Custom Driver Icon
const createDriverIcon = (status = "Online", isSelected = false) => {
    let bg = "linear-gradient(135deg, #15803d, #166534)";
    let shadowColor = "rgba(21, 128, 61, 0.45)";

    if (status === "Stale") {
        bg = "linear-gradient(135deg, #d97706, #b45309)";
        shadowColor = "rgba(217, 119, 6, 0.45)";
    } else if (status === "Offline") {
        bg = "linear-gradient(135deg, #64748b, #475569)";
        shadowColor = "rgba(100, 116, 139, 0.45)";
    }

    const scale = isSelected ? "transform: scale(1.2); z-index: 1000;" : "";

    return L.divIcon({
        className: "custom-driver-marker",
        html: `
            <div style="
                width: 44px;
                height: 44px;
                background: ${bg};
                border: 3px solid #ffffff;
                border-radius: 50%;
                display: flex;
                align-items: center;
                justify-content: center;
                box-shadow: 0 4px 14px ${shadowColor};
                font-size: 20px;
                cursor: pointer;
                ${scale}
                transition: transform 0.2s ease;
            ">
                🚛
            </div>
        `,
        iconSize: [44, 44],
        iconAnchor: [22, 22],
        popupAnchor: [0, -22]
    });
};

// Custom Report Icon
const createReportIcon = (severity, stopIndex, isSelected) => {
    let color = "#16a34a"; // Low
    let bg = "#f0fdf4";
    let iconSymbol = "🟢";

    if (severity === "High") {
        color = "#dc2626";
        bg = "#fef2f2";
        iconSymbol = "🔴";
    } else if (severity === "Medium") {
        color = "#d97706";
        bg = "#fffbeb";
        iconSymbol = "🟠";
    }

    const badgeText = typeof stopIndex === "number" ? stopIndex : "";

    return L.divIcon({
        className: "custom-report-marker",
        html: `
            <div style="
                position: relative;
                width: 38px;
                height: 38px;
                background: ${bg};
                border: 2px solid ${color};
                border-radius: 50%;
                display: flex;
                align-items: center;
                justify-content: center;
                box-shadow: 0 3px 10px rgba(0, 0, 0, 0.2);
                font-size: 16px;
                cursor: pointer;
                ${isSelected ? "transform: scale(1.25); z-index: 999; outline: 3px solid " + color + ";" : ""}
                transition: all 0.2s ease;
            ">
                ${iconSymbol}
                ${badgeText !== "" ? `
                    <span style="
                        position: absolute;
                        top: -6px;
                        right: -6px;
                        background: ${color};
                        color: white;
                        font-size: 10px;
                        font-weight: 800;
                        width: 18px;
                        height: 18px;
                        border-radius: 50%;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        border: 1.5px solid white;
                        box-shadow: 0 1px 4px rgba(0,0,0,0.3);
                    ">
                        ${badgeText}
                    </span>
                ` : ""}
            </div>
        `,
        iconSize: [38, 38],
        iconAnchor: [19, 19],
        popupAnchor: [0, -19]
    });
};

// Map controller to adjust view when markers or selected point changes
function MapBoundsController({ points, selectedPoint }) {
    const map = useMap();

    useEffect(() => {
        if (selectedPoint && typeof selectedPoint.lat === "number" && typeof selectedPoint.lng === "number" && !isNaN(selectedPoint.lat) && !isNaN(selectedPoint.lng)) {
            map.flyTo([selectedPoint.lat, selectedPoint.lng], 14, { duration: 1 });
            return;
        }

        if (points && points.length > 0) {
            const validPoints = points.filter(
                (p) => Array.isArray(p) && p.length === 2 && typeof p[0] === "number" && typeof p[1] === "number" && !isNaN(p[0]) && !isNaN(p[1])
            );
            if (validPoints.length === 1) {
                map.setView(validPoints[0], 14);
            } else if (validPoints.length > 1) {
                const bounds = L.latLngBounds(validPoints);
                map.fitBounds(bounds, { padding: [50, 50] });
            }
        }
    }, [points, selectedPoint, map]);

    return null;
}

function CollectionMap({
    reports = [],
    driverLocation = null,
    driverLocations = [],
    selectedReportId = null,
    selectedDriverId = null,
    selectedAreaId = null,
    zones = [],
    onSelectReport = () => {},
    onSelectDriver = () => {},
    onSelectZone = () => {},
    routeCoordinates = [],
    routeStops = [],
    height = null,
}) {
    const defaultCenter = [23.0225, 72.5714];

    // Combine driver locations
    const activeDrivers = [...driverLocations];
    if (driverLocation && typeof driverLocation.latitude === "number" && typeof driverLocation.longitude === "number") {
        if (!activeDrivers.some((d) => d.driverId === (driverLocation.driverId || "driver-01"))) {
            activeDrivers.push({
                driverId: driverLocation.driverId || "driver-01",
                latitude: driverLocation.latitude,
                longitude: driverLocation.longitude,
                updatedAt: driverLocation.updatedAt || new Date().toISOString(),
                status: driverLocation.status || "Online"
            });
        }
    }

    // Filter valid reports with coordinates
    const validReports = reports.filter((r) => {
        const lat = r?.location?.latitude;
        const lng = r?.location?.longitude;
        return typeof lat === "number" && typeof lng === "number" && !isNaN(lat) && !isNaN(lng);
    });

    // Group identical / overlapping coordinates and apply slight radial offset so all pins remain visible & clickable
    const reportsWithDispersedPositions = useMemo(() => {
        const coordMap = new Map();
        
        validReports.forEach((r) => {
            const key = `${r.location.latitude.toFixed(5)},${r.location.longitude.toFixed(5)}`;
            if (!coordMap.has(key)) coordMap.set(key, []);
            coordMap.get(key).push(r);
        });

        return validReports.map((report) => {
            const key = `${report.location.latitude.toFixed(5)},${report.location.longitude.toFixed(5)}`;
            const group = coordMap.get(key);
            if (!group || group.length <= 1) {
                return { report, lat: report.location.latitude, lng: report.location.longitude };
            }

            const indexInGroup = group.findIndex((item) => item.id === report.id);
            if (indexInGroup === 0) {
                return { report, lat: report.location.latitude, lng: report.location.longitude };
            }

            // Disperse in a small circle (~15-20m radius) so every pin is distinct
            const angle = (2 * Math.PI * indexInGroup) / group.length;
            const offsetDist = 0.00018; // approx 18-20 meters
            const latOffset = offsetDist * Math.cos(angle);
            const lngOffset = (offsetDist / Math.max(0.1, Math.cos((report.location.latitude * Math.PI) / 180))) * Math.sin(angle);

            return {
                report,
                lat: report.location.latitude + latOffset,
                lng: report.location.longitude + lngOffset,
            };
        });
    }, [validReports]);

    // Points for auto bounds
    const pointsForBounds = [];
    activeDrivers.forEach((d) => {
        if (typeof d.latitude === "number" && typeof d.longitude === "number") {
            pointsForBounds.push([d.latitude, d.longitude]);
        }
    });
    reportsWithDispersedPositions.forEach(({ lat, lng }) => {
        pointsForBounds.push([lat, lng]);
    });

    // Selected point for zooming
    let selectedPoint = null;
    if (selectedReportId) {
        const targetReport = validReports.find((r) => r.id === selectedReportId);
        if (targetReport) {
            selectedPoint = { lat: targetReport.location.latitude, lng: targetReport.location.longitude };
        }
    } else if (selectedDriverId) {
        const targetDriver = activeDrivers.find((d) => d.driverId === selectedDriverId);
        if (targetDriver) {
            selectedPoint = { lat: targetDriver.latitude, lng: targetDriver.longitude };
        }
    } else if (selectedAreaId) {
        const targetZone = zones.find((z) => z.id === selectedAreaId);
        if (targetZone && targetZone.center) {
            selectedPoint = { lat: targetZone.center.lat, lng: targetZone.center.lng };
        }
    }

    const center = pointsForBounds.length > 0 ? pointsForBounds[0] : defaultCenter;

    const getStopOrderIndex = (reportId) => {
        if (!routeStops || routeStops.length === 0) return null;
        const idx = routeStops.findIndex((stop) => stop.id === reportId);
        return idx !== -1 ? idx + 1 : null;
    };

    const formatTimeAgo = (isoString) => {
        if (!isoString) return "Unknown";
        const date = new Date(isoString);
        if (isNaN(date.getTime())) return "Unknown";
        const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
        if (seconds < 10) return "Just now";
        if (seconds < 60) return `${seconds}s ago`;
        const mins = Math.floor(seconds / 60);
        if (mins < 60) return `${mins}m ago`;
        return date.toLocaleTimeString();
    };

    return (
        <div className="collection-map-wrapper" style={{ width: "100%", height: height || "clamp(300px, 45vh, 520px)", borderRadius: "18px", overflow: "hidden", position: "relative" }}>
            <MapContainer
                center={center}
                zoom={13}
                style={{ width: "100%", height: "100%" }}
                scrollWheelZoom={true}
            >
                <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />

                <MapBoundsController points={pointsForBounds} selectedPoint={selectedPoint} />

                {/* ZONE / AREA OVERLAY CIRCLES */}
                {zones.map((zone) => {
                    if (!zone.center || typeof zone.center.lat !== "number") return null;
                    const isSelected = selectedAreaId === zone.id;
                    const color = zone.stats?.badgeColor || zone.color || "#16a34a";

                    return (
                        <Circle
                            key={zone.id}
                            center={[zone.center.lat, zone.center.lng]}
                            radius={(zone.radiusKm || 3) * 1000}
                            pathOptions={{
                                color,
                                fillColor: color,
                                fillOpacity: isSelected ? 0.25 : 0.08,
                                weight: isSelected ? 3.5 : 1.5,
                                dashArray: isSelected ? "none" : "4, 4"
                            }}
                            eventHandlers={{
                                click: () => onSelectZone(zone),
                            }}
                        >
                            <Popup>
                                <div style={{ textAlign: "center", padding: "4px", fontFamily: "sans-serif" }}>
                                    <strong style={{ fontSize: "14px", color }}>{zone.name}</strong>
                                    <p style={{ fontSize: "11px", color: "#64748b", margin: "2px 0 6px" }}>{zone.subtitle}</p>
                                    <div style={{ background: "#f8fafc", padding: "6px", borderRadius: "6px", fontSize: "12px", marginBottom: "6px" }}>
                                        Cleanliness Score: <strong style={{ color }}>{zone.stats?.score ?? 100}%</strong>
                                        <br />
                                        Collection Rate: <strong>{zone.stats?.collectionRate ?? 100}%</strong>
                                    </div>
                                    <button
                                        onClick={() => onSelectZone(zone)}
                                        style={{
                                            width: "100%",
                                            padding: "5px",
                                            background: color,
                                            color: "white",
                                            border: "none",
                                            borderRadius: "6px",
                                            fontSize: "11px",
                                            fontWeight: "600",
                                            cursor: "pointer"
                                        }}
                                    >
                                        Inspect Area Details
                                    </button>
                                </div>
                            </Popup>
                        </Circle>
                    );
                })}

                {/* DRIVER MARKERS */}
                {activeDrivers.map((driver) => {
                    const isSelected = driver.driverId === selectedDriverId;
                    const status = driver.status || "Online";

                    return (
                        <Marker
                            key={driver.driverId}
                            position={[driver.latitude, driver.longitude]}
                            icon={createDriverIcon(status, isSelected)}
                            eventHandlers={{
                                click: () => onSelectDriver(driver),
                            }}
                        >
                            <Popup>
                                <div style={{ textAlign: "left", width: "210px", fontFamily: "sans-serif" }}>
                                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                                        <strong style={{ fontSize: "14px", color: "#166534" }}>
                                            🚛 {driver.driverName ? `${driver.driverName} (${driver.driverId.length > 10 ? driver.driverId.slice(0, 8) + '...' : driver.driverId})` : driver.driverId}
                                        </strong>
                                        <span style={{
                                            fontSize: "11px",
                                            fontWeight: "700",
                                            padding: "2px 8px",
                                            borderRadius: "10px",
                                            background: status === "Online" ? "#e6f7ec" : (status === "Stale" ? "#fffbeb" : "#f1f5f9"),
                                            color: status === "Online" ? "#15803d" : (status === "Stale" ? "#d97706" : "#64748b"),
                                            border: `1px solid ${status === "Online" ? "#c2ebd0" : (status === "Stale" ? "#fde68a" : "#cbd5e1")}`
                                        }}>
                                            {status}
                                        </span>
                                    </div>

                                    <div style={{ background: "#f8fafc", padding: "8px", borderRadius: "8px", fontSize: "12px", marginBottom: "8px" }}>
                                        <div><strong>Latitude:</strong> {driver.latitude.toFixed(6)}</div>
                                        <div><strong>Longitude:</strong> {driver.longitude.toFixed(6)}</div>
                                        <div style={{ marginTop: "4px", color: "#64748b", fontSize: "11px" }}>
                                            🕒 Last update: {formatTimeAgo(driver.updatedAt)}
                                        </div>
                                    </div>

                                    <button
                                        onClick={() => onSelectDriver(driver)}
                                        style={{
                                            width: "100%",
                                            padding: "6px",
                                            background: "#166534",
                                            color: "white",
                                            border: "none",
                                            borderRadius: "6px",
                                            fontSize: "12px",
                                            fontWeight: "600",
                                            cursor: "pointer"
                                        }}
                                    >
                                        Inspect Driver Route
                                    </button>
                                </div>
                            </Popup>
                        </Marker>
                    );
                })}

                {/* REPORT MARKERS */}
                {reportsWithDispersedPositions.map(({ report, lat, lng }) => {
                    const isSelected = report.id === selectedReportId;
                    const stopIndex = getStopOrderIndex(report.id);

                    return (
                        <Marker
                            key={report.id || `${lat}-${lng}`}
                            position={[lat, lng]}
                            icon={createReportIcon(report.severity, stopIndex, isSelected)}
                            eventHandlers={{
                                click: () => onSelectReport(report),
                            }}
                        >
                            <Popup>
                                <div style={{ width: "210px", fontFamily: "sans-serif" }}>
                                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                                        <span style={{
                                            fontSize: "11px",
                                            fontWeight: "700",
                                            padding: "2px 8px",
                                            borderRadius: "10px",
                                            background: report.severity === "High" ? "#fef2f2" : (report.severity === "Medium" ? "#fffbeb" : "#f0fdf4"),
                                            color: report.severity === "High" ? "#dc2626" : (report.severity === "Medium" ? "#d97706" : "#16a34a"),
                                            border: `1px solid ${report.severity === "High" ? "#fecaca" : (report.severity === "Medium" ? "#fde68a" : "#bbf7d0")}`
                                        }}>
                                            {report.severity || "Low"} Severity
                                        </span>
                                        {stopIndex && (
                                            <span style={{ fontSize: "11px", fontWeight: "800", color: "#166534" }}>
                                                Stop #{stopIndex}
                                            </span>
                                        )}
                                    </div>

                                    <h4 style={{ margin: "4px 0", fontSize: "15px", color: "#0f172a" }}>
                                        {report.category || "Waste Report"}
                                    </h4>

                                    <p style={{ margin: "2px 0 6px", fontSize: "11px", color: "#64748b", fontFamily: "monospace" }}>
                                        ID: {report.id}
                                    </p>

                                    <div style={{ background: "#f8fafc", padding: "6px 8px", borderRadius: "6px", fontSize: "12px", marginBottom: "8px" }}>
                                        <div><strong>Objects:</strong> {report.objectCount ?? 0}</div>
                                        <div><strong>AI Confidence:</strong> {Math.round((report.confidence || 0) * 100)}%</div>
                                        <div style={{ marginTop: "2px", color: "#64748b", fontSize: "11px" }}>
                                            📍 {report.location.latitude.toFixed(5)}, {report.location.longitude.toFixed(5)}
                                        </div>
                                    </div>

                                    <button
                                        onClick={() => onSelectReport(report)}
                                        style={{
                                            width: "100%",
                                            padding: "6px",
                                            background: "#166534",
                                            color: "white",
                                            border: "none",
                                            borderRadius: "6px",
                                            fontSize: "12px",
                                            fontWeight: "600",
                                            cursor: "pointer"
                                        }}
                                    >
                                        Select Report
                                    </button>
                                </div>
                            </Popup>
                        </Marker>
                    );
                })}

                {/* OSRM ROUTE POLYLINE */}
                {routeCoordinates && routeCoordinates.length > 1 && (
                    <Polyline
                        positions={routeCoordinates}
                        pathOptions={{
                            color: "#16a34a",
                            weight: 5,
                            opacity: 0.85,
                            dashArray: "1, 0",
                            lineCap: "round",
                            lineJoin: "round"
                        }}
                    />
                )}
            </MapContainer>
        </div>
    );
}

export default CollectionMap;
