"""
CleanTrack AI - Illegal Dumping Pattern Detector Service
Analyzes historical citizen waste reports to identify recurring illegal dumping hotspots.
"""

import math
import datetime
from typing import List, Dict, Any, Optional, Tuple

# =========================================================
# CONSTANTS & CONFIGURATION
# =========================================================

DEFAULT_RADIUS_METERS = 100.0

# Keywords indicating medical or hazardous waste items
MEDICAL_HAZARDOUS_KEYWORDS = {
    "syringe", "needle", "gloves", "glove", "medical", "mask", "medicine",
    "pharma", "bandage", "vial", "blister", "hazard", "biohazard",
    "broken-glass", "chemical", "hospital", "toxic", "injection"
}

# High-risk waste classes from YOLO/Gemini
HIGH_RISK_CLASSES = {
    "Broken-glass", "Cigarette", "medical_waste", "hazardous_waste", "chemical_waste"
}


# =========================================================
# GEOGRAPHICAL DISTANCE (HAVERSINE)
# =========================================================

def haversine_distance_meters(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """
    Calculate the great-circle distance between two GPS coordinates in meters.
    """
    R = 6371000.0  # Earth's radius in meters
    d_lat = math.radians(lat2 - lat1)
    d_lon = math.radians(lon2 - lon1)
    
    a = (math.sin(d_lat / 2.0) ** 2 +
         math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) *
         math.sin(d_lon / 2.0) ** 2)
    
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))
    return R * c


# =========================================================
# MEDICAL / HAZARDOUS WASTE ANALYSIS
# =========================================================

def detect_medical_and_hazardous_waste(report: Dict[str, Any]) -> Tuple[bool, int, List[str]]:
    """
    Analyze if a report contains medical or hazardous waste items from category,
    AI detections, description, or detected classes.
    Returns: (is_medical_or_hazard, item_count, detected_items_list)
    """
    detected_items = []
    
    # 1. Check category
    cat = str(report.get("category") or "").lower()
    for kw in MEDICAL_HAZARDOUS_KEYWORDS:
        if kw in cat:
            detected_items.append(report.get("category") or "Medical Waste")
            break

    # 2. Check AI detections list
    detections = report.get("detections") or []
    if isinstance(detections, list):
        for d in detections:
            if isinstance(d, dict):
                c_name = str(d.get("className") or "").strip()
                if c_name in HIGH_RISK_CLASSES or any(kw in c_name.lower() for kw in MEDICAL_HAZARDOUS_KEYWORDS):
                    detected_items.append(c_name)

    # 3. Check description / severity reason
    desc = f"{report.get('description', '')} {report.get('severityReason', '')}".lower()
    for kw in MEDICAL_HAZARDOUS_KEYWORDS:
        if kw in desc and kw not in [item.lower() for item in detected_items]:
            detected_items.append(kw.capitalize())

    unique_items = list(dict.fromkeys(detected_items))
    return len(unique_items) > 0, len(unique_items), unique_items


# =========================================================
# TIME PATTERN ANALYSIS
# =========================================================

def parse_iso_datetime(dt_str: Optional[str]) -> Optional[datetime.datetime]:
    """Parse ISO timestamp with timezone support."""
    if not dt_str:
        return None
    try:
        clean_str = dt_str.replace("Z", "+00:00")
        if "+" not in clean_str and "-" not in clean_str[10:]:
            return datetime.datetime.fromisoformat(clean_str).replace(tzinfo=datetime.timezone.utc)
        return datetime.datetime.fromisoformat(clean_str)
    except Exception:
        return None


def analyze_time_patterns(timestamps: List[datetime.datetime]) -> Dict[str, Any]:
    """
    Analyze temporal recurrence, night-dumping, weekend patterns, and report span.
    """
    if not timestamps:
        return {
            "unique_dates": 0,
            "patterns": ["Isolated incident"],
            "span_days": 0,
            "is_night_pattern": False,
            "is_weekend_pattern": False,
            "is_accelerating": False,
        }

    sorted_times = sorted(timestamps)
    dates = {t.date() for t in sorted_times}
    unique_dates_count = len(dates)
    
    time_span = (sorted_times[-1] - sorted_times[0]).total_seconds() / 86400.0

    # Night hours: 20:00 - 06:00
    night_count = sum(1 for t in sorted_times if t.hour >= 20 or t.hour < 6)
    night_ratio = night_count / len(sorted_times)

    # Weekend: Saturday (5) / Sunday (6)
    weekend_count = sum(1 for t in sorted_times if t.weekday() >= 5)
    weekend_ratio = weekend_count / len(sorted_times)

    # Recency / Acceleration: reports in the last 7 days
    now = datetime.datetime.now(datetime.timezone.utc)
    recent_7d_count = sum(1 for t in sorted_times if (now - t).total_seconds() <= 7 * 86400)
    is_accelerating = recent_7d_count >= (len(sorted_times) * 0.5) and len(sorted_times) >= 3

    patterns = []
    if unique_dates_count >= 4:
        patterns.append("Recurring dumping pattern detected across multiple dates")
    elif unique_dates_count >= 2:
        patterns.append("Repeated waste dumping reported on multiple days")
    elif len(sorted_times) >= 2:
        patterns.append("Multiple reports submitted in same time window")

    if night_ratio >= 0.40 and night_count >= 2:
        patterns.append("Elevated dumping activity during night hours (8 PM - 6 AM)")

    if weekend_ratio >= 0.40 and weekend_count >= 2:
        patterns.append("Elevated dumping activity observed during weekends")

    if is_accelerating:
        patterns.append("Accelerating report frequency in recent 7 days")

    if not patterns:
        patterns.append("Recurring dumping pattern detected in this area")

    return {
        "unique_dates": unique_dates_count,
        "patterns": patterns,
        "span_days": round(time_span, 1),
        "is_night_pattern": night_ratio >= 0.40 and night_count >= 2,
        "is_weekend_pattern": weekend_ratio >= 0.40 and weekend_count >= 2,
        "is_accelerating": is_accelerating,
        "recent_7d_count": recent_7d_count,
    }


# =========================================================
# EXPLAINABLE RISK SCORE CALCULATION
# =========================================================

def calculate_dumping_risk_score(
    report_count: int,
    unique_dates: int,
    severities: List[str],
    has_medical: bool,
    medical_report_count: int,
    recent_7d_count: int,
    avg_confidence: float,
) -> Dict[str, Any]:
    """
    Calculate an explainable 0–100 dumping risk score.
    
    Score Components:
    1. report_frequency_score: 0 - 25 pts
    2. recurrence_score: 0 - 25 pts
    3. severity_score: 0 - 20 pts
    4. hazardous_waste_score: 0 - 25 pts
    5. recency_score: 0 - 10 pts
    """
    # 1. Report frequency (0 - 25)
    if report_count >= 10:
        freq_score = 25
    elif report_count >= 6:
        freq_score = 20
    elif report_count >= 4:
        freq_score = 15
    elif report_count >= 2:
        freq_score = 10
    else:
        freq_score = 5

    # 2. Recurrence / Unique dates (0 - 25)
    if unique_dates >= 5:
        recur_score = 25
    elif unique_dates >= 3:
        recur_score = 18
    elif unique_dates >= 2:
        recur_score = 12
    else:
        recur_score = 5

    # 3. Severity (0 - 20)
    high_count = sum(1 for s in severities if str(s).lower() == "high")
    med_count = sum(1 for s in severities if str(s).lower() == "medium")
    if high_count >= 2:
        sev_score = 20
    elif high_count >= 1:
        sev_score = 15
    elif med_count >= 1:
        sev_score = 10
    else:
        sev_score = 5

    # 4. Hazardous / Medical waste multiplier (0 - 25)
    # If multiple reports contain syringes/gloves on different dates => high risk boost
    if has_medical:
        if medical_report_count >= 3:
            hazard_score = 25
        elif medical_report_count >= 2:
            hazard_score = 20
        else:
            hazard_score = 15
    else:
        hazard_score = 0

    # 5. Recency / Acceleration (0 - 10)
    if recent_7d_count >= 3:
        recency_score = 10
    elif recent_7d_count >= 1:
        recency_score = 6
    else:
        recency_score = 2

    raw_total = freq_score + recur_score + sev_score + hazard_score + recency_score
    
    # Confidence weight factor (scale slight boost if AI confidence is consistently high)
    if avg_confidence >= 0.85:
        raw_total += 3

    final_score = max(0, min(100, raw_total))

    # Risk level classification
    if final_score >= 70 or (has_medical and medical_report_count >= 2 and unique_dates >= 2):
        risk_level = "HIGH"
        # Ensure medical recurrence reaches HIGH threshold
        final_score = max(final_score, 75)
    elif final_score >= 40:
        risk_level = "MEDIUM"
    else:
        risk_level = "LOW"

    return {
        "risk_score": final_score,
        "risk_level": risk_level,
        "factors": {
            "report_frequency_score": freq_score,
            "recurrence_score": recur_score,
            "severity_score": sev_score,
            "hazardous_waste_score": hazard_score,
            "recency_score": recency_score,
        }
    }


# =========================================================
# MAIN PATTERN DETECTOR & GEOGRAPHICAL CLUSTERING
# =========================================================

def detect_dumping_hotspots(
    reports: List[Dict[str, Any]],
    radius_meters: float = DEFAULT_RADIUS_METERS,
    min_reports: int = 2
) -> Dict[str, Any]:
    """
    Cluster citizen reports by geographical proximity within `radius_meters`
    and detect illegal dumping patterns.
    """
    if not reports:
        return {
            "hotspots": [],
            "summary": {
                "total_hotspots": 0,
                "high_risk_count": 0,
                "medium_risk_count": 0,
                "low_risk_count": 0,
                "medical_hotspots_count": 0,
                "radius_meters": radius_meters
            }
        }

    # Extract valid reports with valid GPS
    valid_reports = []
    for r in reports:
        if not isinstance(r, dict):
            continue
        loc = r.get("location") or {}
        lat = loc.get("latitude") if isinstance(loc, dict) else r.get("latitude")
        lng = loc.get("longitude") if isinstance(loc, dict) else r.get("longitude")
        
        try:
            lat = float(lat)
            lng = float(lng)
            if not math.isnan(lat) and not math.isnan(lng) and lat != 0.0 and lng != 0.0:
                valid_reports.append({
                    "id": str(r.get("id") or ""),
                    "createdAt": r.get("createdAt") or r.get("created_at") or "",
                    "lat": lat,
                    "lng": lng,
                    "category": r.get("category") or "Unknown",
                    "severity": r.get("severity") or "Low",
                    "confidence": float(r.get("confidence") or 0.0),
                    "objectCount": int(r.get("objectCount") or r.get("object_count") or 0),
                    "detections": r.get("detections") or [],
                    "description": r.get("description") or "",
                    "severityReason": r.get("severityReason") or r.get("severity_reason") or "",
                    "status": r.get("status") or "reported",
                    "verificationStatus": r.get("verificationStatus") or r.get("verification_status") or "pending",
                    "image": r.get("image") or r.get("image_url"),
                })
        except (ValueError, TypeError):
            continue

    if not valid_reports:
        return {
            "hotspots": [],
            "summary": {
                "total_hotspots": 0,
                "high_risk_count": 0,
                "medium_risk_count": 0,
                "low_risk_count": 0,
                "medical_hotspots_count": 0,
                "radius_meters": radius_meters
            }
        }

    # Greedy Centroid Spatial Clustering
    # Group reports within radius_meters
    clusters: List[List[Dict[str, Any]]] = []
    assigned = set()

    for i, rep in enumerate(valid_reports):
        if i in assigned:
            continue
        
        cluster = [rep]
        assigned.add(i)

        for j, other in enumerate(valid_reports):
            if j in assigned:
                continue
            
            # Check distance to cluster centroid
            c_lat = sum(r["lat"] for r in cluster) / len(cluster)
            c_lng = sum(r["lng"] for r in cluster) / len(cluster)
            
            dist = haversine_distance_meters(c_lat, c_lng, other["lat"], other["lng"])
            if dist <= radius_meters:
                cluster.append(other)
                assigned.add(j)

        clusters.append(cluster)

    # Build Hotspot Objects
    hotspots = []
    high_count = 0
    med_count = 0
    low_count = 0
    medical_hotspot_count = 0

    for idx, cluster in enumerate(clusters):
        # We process clusters having >= min_reports or high severity/medical items
        has_cluster_medical = False
        med_reports = 0
        all_medical_items = []

        for r in cluster:
            is_med, count_med, items_med = detect_medical_and_hazardous_waste(r)
            if is_med:
                has_cluster_medical = True
                med_reports += 1
                all_medical_items.extend(items_med)

        # Include cluster if report_count >= min_reports OR if medical waste detected
        if len(cluster) < min_reports and not has_cluster_medical:
            continue

        c_lat = sum(r["lat"] for r in cluster) / len(cluster)
        c_lng = sum(r["lng"] for r in cluster) / len(cluster)

        # Parse timestamps
        parsed_times = []
        for r in cluster:
            dt = parse_iso_datetime(r["createdAt"])
            if dt:
                parsed_times.append(dt)

        time_analysis = analyze_time_patterns(parsed_times)
        
        # Category breakdown
        cat_counts: Dict[str, int] = {}
        for r in cluster:
            c = r["category"]
            cat_counts[c] = cat_counts.get(c, 0) + 1
        
        dominant_category = max(cat_counts, key=cat_counts.get) if cat_counts else "Mixed Waste"
        if has_cluster_medical:
            dominant_category = "Medical / Hazardous Waste"

        severities = [r["severity"] for r in cluster]
        avg_conf = sum(r["confidence"] for r in cluster) / len(cluster) if cluster else 0.0

        # Calculate explainable risk score
        risk_result = calculate_dumping_risk_score(
            report_count=len(cluster),
            unique_dates=time_analysis["unique_dates"],
            severities=severities,
            has_medical=has_cluster_medical,
            medical_report_count=med_reports,
            recent_7d_count=time_analysis["recent_7d_count"],
            avg_confidence=avg_conf,
        )

        risk_score = risk_result["risk_score"]
        risk_level = risk_result["risk_level"]

        if risk_level == "HIGH":
            high_count += 1
            recommended_action = "Immediate municipal inspection and targeted surveillance recommended."
        elif risk_level == "MEDIUM":
            med_count += 1
            recommended_action = "Scheduled municipal verification and cleanup dispatch recommended."
        else:
            low_count += 1
            recommended_action = "Routine monitoring and periodic driver sweep recommended."

        if has_cluster_medical:
            medical_hotspot_count += 1
            recommended_action = "PRIORITY BIOHAZARD: Hazardous medical waste protocol and municipal inspection required."

        # Date boundaries
        sorted_reports = sorted(cluster, key=lambda x: x["createdAt"] or "")
        first_reported = sorted_reports[0]["createdAt"] if sorted_reports else None
        last_reported = sorted_reports[-1]["createdAt"] if sorted_reports else None

        primary_pattern = time_analysis["patterns"][0] if time_analysis["patterns"] else "Recurring dumping pattern detected"

        hotspots.append({
            "id": f"hotspot-{idx + 1:03d}",
            "latitude": round(c_lat, 6),
            "longitude": round(c_lng, 6),
            "radius_meters": radius_meters,
            "risk_level": risk_level,
            "risk_score": risk_score,
            "report_count": len(cluster),
            "unique_dates": max(1, time_analysis["unique_dates"]),
            "dominant_category": dominant_category,
            "has_medical_waste": has_cluster_medical,
            "medical_item_count": len(set(all_medical_items)),
            "medical_items": list(set(all_medical_items)),
            "first_reported": first_reported,
            "last_reported": last_reported,
            "pattern": primary_pattern,
            "patterns_detected": time_analysis["patterns"],
            "recommended_action": recommended_action,
            "risk_factors": risk_result["factors"],
            "report_ids": [r["id"] for r in cluster],
            "reports_summary": [
                {
                    "id": r["id"],
                    "createdAt": r["createdAt"],
                    "category": r["category"],
                    "severity": r["severity"],
                    "confidence": r["confidence"],
                    "status": r["status"],
                    "verificationStatus": r["verificationStatus"],
                    "image": r.get("image")
                }
                for r in cluster
            ]
        })

    # Sort hotspots by highest risk score first
    hotspots.sort(key=lambda h: h["risk_score"], reverse=True)

    return {
        "hotspots": hotspots,
        "summary": {
            "total_hotspots": len(hotspots),
            "high_risk_count": high_count,
            "medium_risk_count": med_count,
            "low_risk_count": low_count,
            "medical_hotspots_count": medical_hotspot_count,
            "radius_meters": radius_meters
        }
    }
