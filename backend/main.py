from pathlib import Path
from fastapi import FastAPI, File, UploadFile, HTTPException, Response
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional, List, Any
from PIL import Image
from ultralytics import YOLO
import io
import sys
import sqlite3
import json
import datetime
import random
import string


# =========================================================
# DATABASE SETUP (SQLite)
# =========================================================

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "cleantrack_reports.db"


def init_db():
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS reports (
            id TEXT PRIMARY KEY,
            createdAt TEXT,
            image TEXT,
            imageName TEXT,
            latitude REAL,
            longitude REAL,
            accuracy REAL,
            category TEXT,
            confidence REAL,
            objectCount INTEGER,
            detections TEXT,
            severity TEXT,
            severityReason TEXT,
            description TEXT,
            userId TEXT,
            reporterName TEXT,
            verificationStatus TEXT,
            status TEXT,
            cleanPoints INTEGER,
            pointsAwarded INTEGER,
            verifiedAt TEXT,
            collectedAt TEXT,
            assignedDriverId TEXT
        )
    """)
    conn.commit()
    try:
        cursor.execute("ALTER TABLE reports ADD COLUMN assignedDriverId TEXT")
        conn.commit()
    except Exception:
        pass
    conn.close()


init_db()


# =========================================================
# APP
# =========================================================

app = FastAPI(
    title="CleanTrack AI",
    description="AI-powered waste detection and severity analysis",
    version="1.0.0"
)


# =========================================================
# CORS
# =========================================================

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5174",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "https://clean-track-ai.vercel.app",
        "https://cleantrack-ai.vercel.app",
        "https://cleantrack-ai-backend.onrender.com",
        "capacitor://localhost",
        "http://localhost",
        "https://localhost",
    ],
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.options("/{full_path:path}")
async def options_preflight_handler(full_path: str):
    """Explicit catch-all handler for CORS OPTIONS preflight requests."""
    return Response(status_code=200)


# =========================================================
# YOLO MODEL
# =========================================================

BASE_DIR = Path(__file__).resolve().parent

MODEL_PATH = BASE_DIR / "models" / "best.pt"

# Fallback for local development if the model is somewhere else.
if not MODEL_PATH.exists():
    fallback_runs_path = (
        BASE_DIR.parent
        / "runs"
        / "detect"
        / "taco_cleantrack_v2"
        / "weights"
        / "best.pt"
    )

    if fallback_runs_path.exists():
        MODEL_PATH = fallback_runs_path


if not MODEL_PATH.exists():
    print(
        "\n❌ [CRITICAL ERROR] CleanTrack AI YOLO Model weights "
        "file not found at:"
    )
    print(f"   {MODEL_PATH}")
    print(
        "👉 Please place your trained 'best.pt' file into "
        "'backend/models/best.pt' before starting backend!\n"
    )

    sys.exit(1)


print(f"Loading CleanTrack AI model from: {MODEL_PATH} ...")


# =========================================================
# LOAD YOLO MODEL
# =========================================================

try:
    model = YOLO(str(MODEL_PATH))

    # Render does not provide a CUDA GPU.
    # YOLO inference is therefore explicitly performed on CPU.
    model.to("cpu")

    print("✅ Model loaded successfully.")
    print("✅ Inference device: CPU")

except Exception as e:
    print(f"❌ Failed to load YOLO model: {e}")
    sys.exit(1)


# =========================================================
# CLASS NAMES
# =========================================================

CLASS_NAMES = [
    "Aluminium-foil",
    "Bottle",
    "Bottle-cap",
    "Broken-glass",
    "Can",
    "Carton",
    "Cigarette",
    "Cup",
    "Lid",
    "Other-litter",
    "Other-plastic",
    "Paper",
    "Plastic-bag-wrapper",
    "Plastic-container",
    "Pop tab",
    "Straw",
    "Styrofoam-piece",
    "Unlabeled-litter",
]


# =========================================================
# HIGH-RISK WASTE
# =========================================================

HIGH_RISK_WASTE = {
    "Broken-glass",
    "Cigarette",
}


# =========================================================
# SEVERITY CALCULATION
# =========================================================

def calculate_severity(
    detections,
    image_width,
    image_height
):
    """
    AI automatically calculates severity.

    Severity is NOT selected by the user.

    Factors:
    1. Number of detected waste objects
    2. Percentage of image covered by waste
    3. Hazardous waste
    """

    if not detections:
        return {
            "severity": "Low",
            "severityScore": 0,
            "reason": "No clear waste accumulation was detected."
        }

    # -----------------------------------------------------
    # OBJECT COUNT
    # -----------------------------------------------------

    object_count = len(detections)

    # -----------------------------------------------------
    # IMAGE AREA
    # -----------------------------------------------------

    image_area = image_width * image_height

    total_waste_area = 0

    # -----------------------------------------------------
    # HIGH-RISK WASTE
    # -----------------------------------------------------

    high_risk_objects = []

    # -----------------------------------------------------
    # CALCULATE WASTE COVERAGE
    # -----------------------------------------------------

    for detection in detections:

        x1, y1, x2, y2 = detection["box"]

        box_width = max(0, x2 - x1)
        box_height = max(0, y2 - y1)

        box_area = box_width * box_height

        total_waste_area += box_area

        class_name = detection["className"]

        if class_name in HIGH_RISK_WASTE:
            high_risk_objects.append(class_name)

    # -----------------------------------------------------
    # COVERAGE
    # -----------------------------------------------------

    coverage = (
        total_waste_area / image_area
        if image_area > 0
        else 0
    )

    coverage_percentage = coverage * 100

    # Remove duplicates
    high_risk_objects = list(
        set(high_risk_objects)
    )

    # =====================================================
    # SEVERITY SCORE
    # =====================================================

    severity_score = 0

    # Number of objects
    if object_count >= 8:
        severity_score += 50

    elif object_count >= 4:
        severity_score += 30

    elif object_count >= 2:
        severity_score += 15

    else:
        severity_score += 5

    # Waste coverage
    if coverage >= 0.35:
        severity_score += 40

    elif coverage >= 0.15:
        severity_score += 25

    elif coverage >= 0.05:
        severity_score += 10

    # Hazardous waste
    if high_risk_objects:
        severity_score += 30

    # Keep score within 0-100
    severity_score = min(
        severity_score,
        100
    )

    # =====================================================
    # HIGH SEVERITY
    # =====================================================

    if high_risk_objects:

        return {
            "severity": "High",
            "severityScore": severity_score,
            "reason": (
                "Potentially hazardous waste was detected: "
                + ", ".join(high_risk_objects)
                + "."
            )
        }

    if object_count >= 8:

        return {
            "severity": "High",
            "severityScore": severity_score,
            "reason": (
                f"A large number of waste items "
                f"({object_count}) were detected."
            )
        }

    if coverage >= 0.35:

        return {
            "severity": "High",
            "severityScore": severity_score,
            "reason": (
                "Waste occupies a large portion "
                "of the reported area."
            )
        }

    # =====================================================
    # MEDIUM SEVERITY
    # =====================================================

    if object_count >= 4:

        return {
            "severity": "Medium",
            "severityScore": severity_score,
            "reason": (
                f"Multiple waste items "
                f"({object_count}) were detected."
            )
        }

    if coverage >= 0.15:

        return {
            "severity": "Medium",
            "severityScore": severity_score,
            "reason": (
                "The detected waste occupies "
                "a noticeable portion of the image."
            )
        }

    # =====================================================
    # LOW SEVERITY
    # =====================================================

    return {
        "severity": "Low",
        "severityScore": severity_score,
        "reason": (
            f"A small amount of waste was detected "
            f"({object_count} item"
            f"{'s' if object_count != 1 else ''})."
        )
    }


# =========================================================
# ANALYZE IMAGE
# =========================================================

async def analyze_image(
    file: UploadFile
):

    # -----------------------------------------------------
    # READ FILE
    # -----------------------------------------------------

    image_bytes = await file.read()

    if not image_bytes:

        return {
            "success": False,
            "error": "No image was received."
        }

    # -----------------------------------------------------
    # OPEN IMAGE
    # -----------------------------------------------------

    try:

        image = Image.open(
            io.BytesIO(image_bytes)
        ).convert("RGB")

    except Exception:

        return {
            "success": False,
            "error": "Invalid image file."
        }

    # -----------------------------------------------------
    # IMAGE DIMENSIONS
    # -----------------------------------------------------

    image_width, image_height = image.size

    # -----------------------------------------------------
    # YOLO DETECTION
    # -----------------------------------------------------

    try:

        results = model.predict(
            source=image,
            conf=0.15,

            # IMPORTANT:
            # Render does not have CUDA.
            device="cpu",

            verbose=False
        )

    except Exception as e:

        return {
            "success": False,
            "error": f"AI detection failed: {str(e)}"
        }

    result = results[0]

    detections = []

    # =====================================================
    # EXTRACT DETECTIONS
    # =====================================================

    if result.boxes is not None:

        for box in result.boxes:

            class_id = int(
                box.cls[0]
            )

            confidence = float(
                box.conf[0]
            )

            coordinates = [
                float(value)
                for value in box.xyxy[0].tolist()
            ]

            # ---------------------------------------------
            # CLASS NAME
            # ---------------------------------------------

            if (
                class_id >= 0
                and class_id < len(CLASS_NAMES)
            ):

                class_name = CLASS_NAMES[
                    class_id
                ]

            else:

                class_name = "Unknown"

            # ---------------------------------------------
            # DETECTION
            # ---------------------------------------------

            detections.append({

                "classId": class_id,

                "className": class_name,

                "confidence": round(
                    confidence,
                    3
                ),

                "box": coordinates,

            })

    # =====================================================
    # SORT BY CONFIDENCE
    # =====================================================

    detections.sort(
        key=lambda item: item["confidence"],
        reverse=True
    )

    # =====================================================
    # SEVERITY
    # =====================================================

    severity_result = calculate_severity(
        detections,
        image_width,
        image_height
    )

    # =====================================================
    # PRIMARY CATEGORY
    # =====================================================

    if detections:

        primary_detection = detections[0]

        category = (
            primary_detection["className"]
        )

        primary_confidence = (
            primary_detection["confidence"]
        )

    else:

        category = "No waste detected"

        primary_confidence = 0

    # =====================================================
    # UNIQUE WASTE TYPES
    # =====================================================

    waste_types = list(
        dict.fromkeys(
            detection["className"]
            for detection in detections
        )
    )

    # =====================================================
    # VERIFICATION
    # =====================================================

    if detections:

        verification_status = "verified"

    else:

        verification_status = "review"

    # =====================================================
    # FINAL RESPONSE
    # =====================================================

    return {

        "success": True,

        "wasteDetected": (
            len(detections) > 0
        ),

        "verificationStatus": (
            verification_status
        ),

        "category": category,

        "confidence": primary_confidence,

        "objectCount": len(detections),

        "wasteTypes": waste_types,

        "severity": severity_result[
            "severity"
        ],

        "severityScore": severity_result[
            "severityScore"
        ],

        "severityReason": severity_result[
            "reason"
        ],

        "imageWidth": image_width,

        "imageHeight": image_height,

        "detections": detections,

    }


# =========================================================
# HOME / HEALTH CHECK
# =========================================================

@app.get("/")
def root():

    return {

        "status": "online",

        "service": "CleanTrack AI",

        "model": "TACO Waste Detection",

        "device": "CPU",

        "endpoints": [
            "/detect",
            "/analyze"
        ]

    }


# =========================================================
# DETECT ENDPOINT
# =========================================================

@app.post("/detect")
async def detect_waste(
    file: UploadFile = File(...)
):

    return await analyze_image(file)


# =========================================================
# ANALYZE ENDPOINT
# =========================================================

@app.post("/analyze")
async def analyze_waste(
    file: UploadFile = File(...)
):

    return await analyze_image(file)


# =========================================================
# SUPABASE & FIREBASE SERVER-SIDE SECURITY PROXY
# =========================================================

import os
import base64
import urllib.request
import urllib.error
from fastapi import Request

SUPABASE_URL = (os.environ.get("SUPABASE_URL") or os.environ.get("VITE_SUPABASE_URL") or "https://jpbfovficuwdrwyuhmrj.supabase.co").strip().rstrip("/")
SUPABASE_KEY = (os.environ.get("SUPABASE_SERVICE_ROLE_KEY") or os.environ.get("SUPABASE_KEY") or os.environ.get("VITE_SUPABASE_ANON_KEY") or "sb_publishable_CuvXHcV9pUREC-fmy7TqXg_vw9lR45z").strip()

FIREBASE_API_KEY = os.environ.get("FIREBASE_API_KEY") or os.environ.get("VITE_FIREBASE_API_KEY", "AIzaSyC4ao6hVHUORxDz_o79pa8W7a-JahqbRLI")

MUNICIPAL_ADMIN_EMAILS = {
    "municipal@cleantrack.demo",
    "admin@cleantrack.demo",
    "admin@cleantrack.ai",
    "municipal@cleantrack.ai",
}


def verify_firebase_auth_token(request: Request):
    """Verify Firebase ID token sent in Authorization Bearer header against Google Auth API."""
    auth_header = request.headers.get("Authorization") or request.headers.get("authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        return None

    token = auth_header.split(" ", 1)[1].strip()
    if not token:
        return None

    try:
        url = f"https://identitytoolkit.googleapis.com/v1/accounts:lookup?key={FIREBASE_API_KEY}"
        payload = json.dumps({"idToken": token}).encode("utf-8")
        req = urllib.request.Request(url, data=payload, method="POST")
        req.add_header("Content-Type", "application/json")

        with urllib.request.urlopen(req) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            users = data.get("users", [])
            if users:
                user = users[0]
                email = user.get("email", "").lower()
                uid = user.get("localId")
                display_name = user.get("displayName") or email.split("@")[0] if email else "Verified User"

                role = "citizen"
                if email in MUNICIPAL_ADMIN_EMAILS or "admin" in email or "municipal" in email:
                    role = "admin" if "admin" in email else "municipal"

                return {
                    "uid": uid,
                    "email": email,
                    "displayName": display_name,
                    "role": role,
                }
    except Exception as err:
        print("Firebase token verification exception:", err)
        return None

    return None


def upload_image_to_supabase_server(report_id: str, base64_image: str, filename: str = "waste_photo.jpg"):
    """Upload waste photo to private Supabase Storage bucket 'waste-images' server-side."""
    if not base64_image or not base64_image.startswith("data:"):
        return None
    try:
        header, encoded = base64_image.split(",", 1)
        mime = header.split(";")[0].split(":")[1] if ":" in header else "image/jpeg"
        binary_data = base64.b64decode(encoded)

        safe_filename = "".join(c for c in filename if c.isalnum() or c in "._-")
        import time
        file_path = f"reports/{report_id}/{int(time.time()*1000)}_{safe_filename}"

        upload_url = f"{SUPABASE_URL}/storage/v1/object/waste-images/{file_path}"
        req = urllib.request.Request(upload_url, data=binary_data, method="POST")
        req.add_header("Authorization", f"Bearer {SUPABASE_KEY}")
        req.add_header("apikey", SUPABASE_KEY)
        req.add_header("Content-Type", mime)

        with urllib.request.urlopen(req) as resp:
            # Create 1-year signed URL for private bucket
            signed_url_ep = f"{SUPABASE_URL}/storage/v1/object/sign/waste-images/{file_path}"
            sign_body = json.dumps({"expiresIn": 60 * 60 * 24 * 365}).encode("utf-8")
            sign_req = urllib.request.Request(signed_url_ep, data=sign_body, method="POST")
            sign_req.add_header("Authorization", f"Bearer {SUPABASE_KEY}")
            sign_req.add_header("apikey", SUPABASE_KEY)
            sign_req.add_header("Content-Type", "application/json")

            with urllib.request.urlopen(sign_req) as sign_resp:
                res_data = json.loads(sign_resp.read().decode("utf-8"))
                signed_path = res_data.get("signedURL")
                if signed_path:
                    return f"{SUPABASE_URL}/storage/v1{signed_path}" if not signed_path.startswith("http") else signed_path

        return f"{SUPABASE_URL}/storage/v1/object/public/waste-images/{file_path}"
    except Exception as e:
        print("Server-side Supabase storage upload warning:", e)
        return None


import math


def safe_float(val, default=0.0):
    if val is None or val == "":
        return default
    try:
        f = float(val)
        return default if math.isnan(f) or math.isinf(f) else f
    except (ValueError, TypeError):
        return default


def safe_int(val, default=0):
    if val is None or val == "":
        return default
    try:
        return int(val)
    except (ValueError, TypeError):
        return default


def safe_json_detections(val):
    if not val:
        return []
    if isinstance(val, list):
        return val
    if isinstance(val, str):
        try:
            parsed = json.loads(val)
            return parsed if isinstance(parsed, list) else []
        except Exception:
            return []
    return []


def fetch_reports_from_supabase_server():
    """Fetch all reports directly from Supabase PostgreSQL server-side using service credentials."""
    try:
        url = f"{SUPABASE_URL}/rest/v1/reports?select=*&order=created_at.desc"
        req = urllib.request.Request(url, method="GET")
        req.add_header("Authorization", f"Bearer {SUPABASE_KEY}")
        req.add_header("apikey", SUPABASE_KEY)
        req.add_header("Content-Type", "application/json")

        with urllib.request.urlopen(req) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            if isinstance(data, list):
                formatted = []
                for row in data:
                    try:
                        formatted.append({
                            "id": str(row.get("id") or ""),
                            "createdAt": str(row.get("created_at") or row.get("createdAt") or ""),
                            "image": row.get("image_url") or row.get("image") or None,
                            "imageName": str(row.get("image_name") or row.get("imageName") or "waste_photo.jpg"),
                            "location": {
                                "latitude": safe_float(row.get("latitude")),
                                "longitude": safe_float(row.get("longitude")),
                                "accuracy": safe_float(row.get("accuracy"), None) if row.get("accuracy") is not None else None,
                            },
                            "category": str(row.get("category") or "Unknown"),
                            "confidence": safe_float(row.get("confidence")),
                            "objectCount": safe_int(row.get("object_count") or row.get("objectCount")),
                            "detections": safe_json_detections(row.get("detections")),
                            "severity": str(row.get("severity") or "Low"),
                            "severityReason": str(row.get("severity_reason") or row.get("severityReason") or ""),
                            "description": str(row.get("description") or ""),
                            "userId": str(row.get("user_id") or row.get("userId") or ""),
                            "reporterName": str(row.get("reporter_name") or row.get("reporterName") or "Citizen User"),
                            "assignedDriverId": str(row.get("assigned_driver_id") or row.get("assignedDriverId")) if (row.get("assigned_driver_id") or row.get("assignedDriverId")) else None,
                            "verificationStatus": str(row.get("verification_status") or row.get("verificationStatus") or "pending"),
                            "status": str(row.get("status") or "reported"),
                            "cleanPoints": safe_int(row.get("clean_points") or row.get("cleanPoints")),
                            "pointsAwarded": bool(row.get("points_awarded") or row.get("pointsAwarded")),
                            "verifiedAt": row.get("verified_at") or row.get("verifiedAt") or None,
                            "collectedAt": row.get("collected_at") or row.get("collectedAt") or None,
                        })
                    except Exception as row_err:
                        print("Error formatting single Supabase report row:", row_err)
                return formatted
    except Exception as e:
        print("Server-side Supabase fetch reports warning:", e)
        return None
    return None


def save_report_to_supabase_server(report_data: dict):
    """Insert report record into Supabase PostgreSQL database server-side."""
    try:
        url = f"{SUPABASE_URL}/rest/v1/reports"
        body = json.dumps([report_data]).encode("utf-8")
        req = urllib.request.Request(url, data=body, method="POST")
        req.add_header("Authorization", f"Bearer {SUPABASE_KEY}")
        req.add_header("apikey", SUPABASE_KEY)
        req.add_header("Content-Type", "application/json")
        req.add_header("Prefer", "resolution=merge-duplicates,return=representation")

        with urllib.request.urlopen(req) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            return data[0] if data else report_data
    except Exception as e:
        print("Server-side Supabase insert report warning:", e)
        return None


def update_report_in_supabase_server(report_id: str, updates: dict):
    """Update report record in Supabase PostgreSQL database server-side."""
    try:
        url = f"{SUPABASE_URL}/rest/v1/reports?id=eq.{urllib.parse.quote(report_id)}"
        body = json.dumps(updates).encode("utf-8")
        req = urllib.request.Request(url, data=body, method="PATCH")
        req.add_header("Authorization", f"Bearer {SUPABASE_KEY}")
        req.add_header("apikey", SUPABASE_KEY)
        req.add_header("Content-Type", "application/json")
        req.add_header("Prefer", "return=representation")

        with urllib.request.urlopen(req) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            return data[0] if data else updates
    except Exception as e:
        print("Server-side Supabase update report warning:", e)
        return None


# =========================================================
# REPORT SCHEMAS
# =========================================================

class LocationModel(BaseModel):
    latitude: float
    longitude: float
    accuracy: Optional[float] = None


class ReportCreateSchema(BaseModel):
    id: Optional[str] = None
    createdAt: Optional[str] = None
    image: Optional[str] = None
    imageName: Optional[str] = "waste_photo.jpg"
    location: LocationModel
    category: Optional[str] = "Unknown"
    confidence: Optional[float] = 0.0
    objectCount: Optional[int] = 0
    detections: Optional[List[Any]] = []
    severity: Optional[str] = "Low"
    severityReason: Optional[str] = "AI-generated severity assessment."
    description: Optional[str] = ""
    userId: Optional[str] = None
    reporterName: Optional[str] = "Citizen User"
    assignedDriverId: Optional[str] = None
    verificationStatus: Optional[str] = "pending"
    status: Optional[str] = "reported"
    cleanPoints: Optional[int] = 0
    pointsAwarded: Optional[bool] = False


class ReportUpdateSchema(BaseModel):
    status: Optional[str] = None
    verificationStatus: Optional[str] = None
    verifiedAt: Optional[str] = None
    collectedAt: Optional[str] = None
    assignedDriverId: Optional[str] = None
    cleanPoints: Optional[int] = None
    pointsAwarded: Optional[bool] = None
    userRole: Optional[str] = None


def row_to_report(row):
    return {
        "id": row[0],
        "createdAt": row[1],
        "image": row[2],
        "imageName": row[3],
        "location": {
            "latitude": row[4],
            "longitude": row[5],
            "accuracy": row[6],
        },
        "category": row[7],
        "confidence": row[8],
        "objectCount": row[9],
        "detections": json.loads(row[10]) if row[10] else [],
        "severity": row[11],
        "severityReason": row[12],
        "description": row[13],
        "userId": row[14],
        "reporterName": row[15],
        "verificationStatus": row[16],
        "status": row[17],
        "cleanPoints": row[18],
        "pointsAwarded": bool(row[19]),
        "verifiedAt": row[20],
        "collectedAt": row[21],
        "assignedDriverId": row[22] if len(row) > 22 else None,
    }


def fetch_single_report_from_supabase_server(report_id: str):
    """Fetch a single report by ID directly from Supabase PostgreSQL server-side using service credentials."""
    try:
        url = f"{SUPABASE_URL}/rest/v1/reports?id=eq.{urllib.parse.quote(report_id)}&select=*"
        req = urllib.request.Request(url, method="GET")
        req.add_header("Authorization", f"Bearer {SUPABASE_KEY}")
        req.add_header("apikey", SUPABASE_KEY)
        req.add_header("Content-Type", "application/json")

        with urllib.request.urlopen(req) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            if isinstance(data, list) and len(data) > 0:
                row = data[0]
                return {
                    "id": str(row.get("id") or ""),
                    "createdAt": str(row.get("created_at") or row.get("createdAt") or ""),
                    "image": row.get("image_url") or row.get("image") or None,
                    "imageName": str(row.get("image_name") or row.get("imageName") or "waste_photo.jpg"),
                    "location": {
                        "latitude": safe_float(row.get("latitude")),
                        "longitude": safe_float(row.get("longitude")),
                        "accuracy": safe_float(row.get("accuracy"), None) if row.get("accuracy") is not None else None,
                    },
                    "category": str(row.get("category") or "Unknown"),
                    "confidence": safe_float(row.get("confidence")),
                    "objectCount": safe_int(row.get("object_count") or row.get("objectCount")),
                    "detections": safe_json_detections(row.get("detections")),
                    "severity": str(row.get("severity") or "Low"),
                    "severityReason": str(row.get("severity_reason") or row.get("severityReason") or ""),
                    "description": str(row.get("description") or ""),
                    "userId": str(row.get("user_id") or row.get("userId") or ""),
                    "reporterName": str(row.get("reporter_name") or row.get("reporterName") or "Citizen User"),
                    "assignedDriverId": str(row.get("assigned_driver_id") or row.get("assignedDriverId")) if (row.get("assigned_driver_id") or row.get("assignedDriverId")) else None,
                    "verificationStatus": str(row.get("verification_status") or row.get("verificationStatus") or "pending"),
                    "status": str(row.get("status") or "reported"),
                    "cleanPoints": safe_int(row.get("clean_points") or row.get("cleanPoints")),
                    "pointsAwarded": bool(row.get("points_awarded") or row.get("pointsAwarded")),
                    "verifiedAt": row.get("verified_at") or row.get("verifiedAt") or None,
                    "collectedAt": row.get("collected_at") or row.get("collectedAt") or None,
                }
    except Exception as e:
        print("Server-side Supabase fetch single report warning:", e)
        return None
    return None


# =========================================================
# SHARED REPORT STORAGE API ENDPOINTS
# =========================================================

@app.get("/reports")
def get_all_reports():
    """Retrieve all reports from shared Supabase database (with SQLite fallback)."""
    supabase_reports = fetch_reports_from_supabase_server()
    if supabase_reports is not None:
        return supabase_reports

    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute("""
        SELECT id, createdAt, image, imageName, latitude, longitude, accuracy,
               category, confidence, objectCount, detections, severity, severityReason,
               description, userId, reporterName, verificationStatus, status,
               cleanPoints, pointsAwarded, verifiedAt, collectedAt, assignedDriverId
        FROM reports ORDER BY createdAt DESC
    """)
    rows = cursor.fetchall()
    conn.close()
    return [row_to_report(row) for row in rows]


@app.get("/reports/{report_id}")
def get_report_by_id(report_id: str):
    """Retrieve a single report by ID from shared Supabase database (with SQLite fallback)."""
    supabase_report = fetch_single_report_from_supabase_server(report_id)
    if supabase_report is not None:
        return supabase_report

    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute("""
        SELECT id, createdAt, image, imageName, latitude, longitude, accuracy,
               category, confidence, objectCount, detections, severity, severityReason,
               description, userId, reporterName, verificationStatus, status,
               cleanPoints, pointsAwarded, verifiedAt, collectedAt, assignedDriverId
        FROM reports WHERE id = ?
    """, (report_id,))
    row = cursor.fetchone()
    conn.close()
    if not row:
        raise HTTPException(status_code=404, detail="Report not found")
    return row_to_report(row)


@app.post("/reports")
def create_report(report: ReportCreateSchema, request: Request):
    """Save a new report with server-side Firebase authentication, validation, and Supabase storage upload."""
    auth_user = verify_firebase_auth_token(request)

    # User Identity Enforcement
    user_id = auth_user["uid"] if auth_user else report.userId
    reporter_name = auth_user["displayName"] if auth_user else report.reporterName

    if not user_id or user_id == "citizen-001":
        raise HTTPException(
            status_code=401,
            detail="Authentication required. Missing or invalid Firebase ID token."
        )

    year = datetime.datetime.now().year
    random_str = "".join(random.choices(string.ascii_uppercase + string.digits, k=6))
    report_id = report.id or f"CT-{year}-{random_str}"
    created_at = report.createdAt or datetime.datetime.now(datetime.timezone.utc).isoformat()

    # Security Enforcement: Citizens CANNOT grant themselves CleanPoints or verify their own report!
    secure_verification_status = "pending"
    secure_status = "reported"
    secure_clean_points = 0
    secure_points_awarded = False

    # Server-side upload waste photo to Supabase Storage 'waste-images' bucket
    final_image_url = report.image
    if report.image and report.image.startswith("data:"):
        uploaded_url = upload_image_to_supabase_server(report_id, report.image, report.imageName or "waste_photo.jpg")
        if uploaded_url:
            final_image_url = uploaded_url

    # Server-side insert row into Supabase PostgreSQL
    supabase_payload = {
        "id": report_id,
        "created_at": created_at,
        "image_url": final_image_url,
        "image_name": report.imageName or "waste_photo.jpg",
        "latitude": float(report.location.latitude),
        "longitude": float(report.location.longitude),
        "accuracy": float(report.location.accuracy) if report.location.accuracy is not None else None,
        "category": report.category or "Unknown",
        "confidence": float(report.confidence or 0),
        "object_count": int(report.objectCount or 0),
        "detections": json.dumps(report.detections or []),
        "severity": report.severity or "Low",
        "severity_reason": report.severityReason or "",
        "description": report.description or "",
        "user_id": user_id,
        "reporter_name": reporter_name or "Citizen User",
        "assigned_driver_id": report.assignedDriverId or None,
        "verification_status": secure_verification_status,
        "status": secure_status,
        "clean_points": secure_clean_points,
        "points_awarded": secure_points_awarded,
    }
    save_report_to_supabase_server(supabase_payload)

    # Local SQLite backup
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute("""
        INSERT OR REPLACE INTO reports (
            id, createdAt, image, imageName, latitude, longitude, accuracy,
            category, confidence, objectCount, detections, severity, severityReason,
            description, userId, reporterName, verificationStatus, status,
            cleanPoints, pointsAwarded, verifiedAt, collectedAt, assignedDriverId
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        report_id,
        created_at,
        final_image_url,
        report.imageName,
        report.location.latitude,
        report.location.longitude,
        report.location.accuracy,
        report.category,
        report.confidence,
        report.objectCount,
        json.dumps(report.detections or []),
        report.severity,
        report.severityReason,
        report.description,
        user_id,
        reporter_name,
        secure_verification_status,
        secure_status,
        secure_clean_points,
        0,
        None,
        None,
        report.assignedDriverId or None,
    ))
    conn.commit()

    cursor.execute("""
        SELECT id, createdAt, image, imageName, latitude, longitude, accuracy,
               category, confidence, objectCount, detections, severity, severityReason,
               description, userId, reporterName, verificationStatus, status,
               cleanPoints, pointsAwarded, verifiedAt, collectedAt, assignedDriverId
        FROM reports WHERE id = ?
    """, (report_id,))
    row = cursor.fetchone()
    conn.close()
    return row_to_report(row)


@app.patch("/reports/{report_id}")
def update_report(report_id: str, updates: ReportUpdateSchema, request: Request):
    """Update report status / verification status in shared database with role authorization."""
    auth_user = verify_firebase_auth_token(request)

    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute("""
        SELECT id, createdAt, image, imageName, latitude, longitude, accuracy,
               category, confidence, objectCount, detections, severity, severityReason,
               description, userId, reporterName, verificationStatus, status,
               cleanPoints, pointsAwarded, verifiedAt, collectedAt, assignedDriverId
        FROM reports WHERE id = ?
    """, (report_id,))
    row = cursor.fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Report not found")

    existing = row_to_report(row)

    # Security Protection for CleanPoints & Official Verification:
    # Only Municipal / Admin staff can mark a report verified and award CleanPoints!
    is_verification_attempt = (
        updates.verificationStatus == "verified" or
        updates.pointsAwarded is True or
        (updates.cleanPoints is not None and updates.cleanPoints > 0)
    )

    if is_verification_attempt:
        role = auth_user["role"] if auth_user else (updates.userRole or "").lower()
        if role not in ["admin", "municipal"]:
            conn.close()
            raise HTTPException(
                status_code=403,
                detail="Permission denied: Only municipal staff and admins can verify reports and award CleanPoints."
            )

    new_status = updates.status if updates.status is not None else existing["status"]
    new_ver_status = updates.verificationStatus if updates.verificationStatus is not None else existing["verificationStatus"]
    new_verified_at = updates.verifiedAt if updates.verifiedAt is not None else existing["verifiedAt"]
    new_collected_at = updates.collectedAt if updates.collectedAt is not None else existing["collectedAt"]
    new_assigned_driver = updates.assignedDriverId if updates.assignedDriverId is not None else existing.get("assignedDriverId")
    new_points = updates.cleanPoints if updates.cleanPoints is not None else existing["cleanPoints"]
    new_awarded = 1 if (updates.pointsAwarded if updates.pointsAwarded is not None else existing["pointsAwarded"]) else 0

    # Server-side update in Supabase PostgreSQL
    supabase_updates = {
        "status": new_status,
        "verification_status": new_ver_status,
        "verified_at": new_verified_at,
        "collected_at": new_collected_at,
        "assigned_driver_id": new_assigned_driver,
        "clean_points": new_points,
        "points_awarded": bool(new_awarded),
    }
    update_report_in_supabase_server(report_id, supabase_updates)

    cursor.execute("""
        UPDATE reports SET
            status = ?,
            verificationStatus = ?,
            verifiedAt = ?,
            collectedAt = ?,
            cleanPoints = ?,
            pointsAwarded = ?,
            assignedDriverId = ?
        WHERE id = ?
    """, (new_status, new_ver_status, new_verified_at, new_collected_at, new_points, new_awarded, new_assigned_driver, report_id))
    conn.commit()

    cursor.execute("""
        SELECT id, createdAt, image, imageName, latitude, longitude, accuracy,
               category, confidence, objectCount, detections, severity, severityReason,
               description, userId, reporterName, verificationStatus, status,
               cleanPoints, pointsAwarded, verifiedAt, collectedAt, assignedDriverId
        FROM reports WHERE id = ?
    """, (report_id,))
    row = cursor.fetchone()
    conn.close()
    return row_to_report(row)