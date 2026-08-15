from pathlib import Path
from fastapi import FastAPI, File, UploadFile, HTTPException, Response
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional, List, Any
from PIL import Image
from ultralytics import YOLO
import asyncio
import io
import sys
import sqlite3
import json
import datetime
import random
import string
import time as _detect_time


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
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS driver_locations (
            driver_id TEXT PRIMARY KEY,
            driver_name TEXT,
            latitude REAL,
            longitude REAL,
            accuracy REAL,
            heading REAL,
            speed REAL,
            last_seen TEXT,
            is_online INTEGER,
            updated_at TEXT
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
# YOLO INPUT SIZE LIMIT
# 640px matches YOLO training resolution and dramatically cuts CPU inference time.
# Full-resolution camera photos (1080p/4K) would otherwise take 30-60s on CPU.
# =========================================================
_YOLO_MAX_SIZE = 640


# =========================================================
# ANALYZE IMAGE
# =========================================================

async def analyze_image(
    file: UploadFile
):

    _t0 = _detect_time.time()
    print(f"DETECT STEP 1: Request received  filename={file.filename}  content_type={file.content_type}")

    # -----------------------------------------------------
    # READ FILE
    # -----------------------------------------------------

    image_bytes = await file.read()

    if not image_bytes:

        return {
            "success": False,
            "error": "No image was received."
        }

    print(f"DETECT STEP 2: Image decoded  size={len(image_bytes):,} bytes  elapsed={_detect_time.time()-_t0:.2f}s")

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
    # IMAGE DIMENSIONS (original, before resize)
    # -----------------------------------------------------

    orig_width, orig_height = image.size
    print(f"DETECT STEP 3: Image dimensions  {orig_width}x{orig_height}  elapsed={_detect_time.time()-_t0:.2f}s")

    # -----------------------------------------------------
    # RESIZE TO YOLO INPUT SIZE
    # Large images (phone camera) dramatically slow CPU inference.
    # YOLO was trained at 640px — resizing here is lossless for accuracy.
    # -----------------------------------------------------

    if orig_width > _YOLO_MAX_SIZE or orig_height > _YOLO_MAX_SIZE:
        scale = _YOLO_MAX_SIZE / max(orig_width, orig_height)
        new_w = int(orig_width * scale)
        new_h = int(orig_height * scale)
        image = image.resize((new_w, new_h), Image.LANCZOS)
        print(f"  Resized to {new_w}x{new_h} for inference")

    image_width, image_height = image.size

    # -----------------------------------------------------
    # YOLO DETECTION
    # Run model.predict() in a thread pool so it does NOT
    # block the uvicorn async event loop, which would starve
    # keep-alive responses and trigger Render's 30s proxy timeout.
    # -----------------------------------------------------

    print(f"DETECT STEP 4: YOLO inference started  input={image_width}x{image_height}  elapsed={_detect_time.time()-_t0:.2f}s")
    _t_infer = _detect_time.time()

    def _run_inference():
        return model.predict(
            source=image,
            conf=0.15,
            device="cpu",
            verbose=False,
        )

    try:
        loop = asyncio.get_event_loop()
        results = await loop.run_in_executor(None, _run_inference)
    except Exception as e:
        return {
            "success": False,
            "error": f"AI detection failed: {str(e)}"
        }

    print(f"DETECT STEP 5: YOLO inference completed  elapsed={_detect_time.time()-_t_infer:.2f}s  total={_detect_time.time()-_t0:.2f}s")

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

    print(f"DETECT STEP 6: Response generated  objects={len(detections)}  category={category}  total_elapsed={_detect_time.time()-_t0:.2f}s")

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
import io
import socket
import urllib.request
import urllib.error
import urllib.parse
import time as _time_module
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


# HTTP timeout (seconds) used for all external network calls in this backend
_HTTP_TIMEOUT = 15

# Startup diagnostic log for Supabase configuration
_key_is_service_role = len(SUPABASE_KEY) > 100 or "service" in SUPABASE_KEY.lower()
print(f"[REPORT DEBUG] Backend initialized with SUPABASE_URL: {SUPABASE_URL}")
print(f"[REPORT DEBUG] SUPABASE_KEY type: {'service_role' if _key_is_service_role else 'anon/publishable (WARNING: RLS may block operations without service_role key)'} (prefix: {SUPABASE_KEY[:10]}...)")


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

        with urllib.request.urlopen(req, timeout=_HTTP_TIMEOUT) as resp:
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


def _compress_image_bytes(raw_bytes: bytes, max_width: int = 1280, quality: int = 75) -> (bytes, str):
    """
    Resize the image to at most max_width pixels wide and re-encode as JPEG at the given quality.
    Returns (compressed_bytes, "image/jpeg").
    Falls back to the original bytes if Pillow is unavailable or fails.
    """
    try:
        from PIL import Image as PILImage
        img = PILImage.open(io.BytesIO(raw_bytes))
        if img.mode not in ("RGB", "L"):
            img = img.convert("RGB")
        w, h = img.size
        if w > max_width:
            new_h = int(h * max_width / w)
            img = img.resize((max_width, new_h), PILImage.LANCZOS)
        buf = io.BytesIO()
        img.save(buf, format="JPEG", quality=quality, optimize=True)
        compressed = buf.getvalue()
        print(f"  Image compressed: {len(raw_bytes):,} bytes → {len(compressed):,} bytes ({100*len(compressed)//len(raw_bytes)}%)")
        return compressed, "image/jpeg"
    except Exception as compress_err:
        print(f"  Image compression skipped ({compress_err}), using original.")
        return raw_bytes, "image/jpeg"


def upload_image_to_supabase_server(report_id: str, base64_image: str, filename: str = "waste_photo.jpg"):
    """Upload waste photo to private Supabase Storage bucket 'waste-images' server-side."""
    if not base64_image or not base64_image.startswith("data:"):
        return None
    try:
        header, encoded = base64_image.split(",", 1)
        raw_binary = base64.b64decode(encoded)
        print(f"  Raw decoded image size: {len(raw_binary):,} bytes")

        # Compress before upload to reduce upload time significantly
        binary_data, mime = _compress_image_bytes(raw_binary)

        safe_filename = "".join(c for c in filename if c.isalnum() or c in "._-")
        if not safe_filename.lower().endswith(".jpg") and not safe_filename.lower().endswith(".jpeg"):
            safe_filename = safe_filename.rsplit(".", 1)[0] + ".jpg"
        file_path = f"reports/{report_id}/{int(_time_module.time()*1000)}_{safe_filename}"

        upload_url = f"{SUPABASE_URL}/storage/v1/object/waste-images/{file_path}"
        req = urllib.request.Request(upload_url, data=binary_data, method="POST")
        req.add_header("Authorization", f"Bearer {SUPABASE_KEY}")
        req.add_header("apikey", SUPABASE_KEY)
        req.add_header("Content-Type", mime)

        with urllib.request.urlopen(req, timeout=_HTTP_TIMEOUT) as resp:
            _upload_status = resp.status

        print(f"  Supabase Storage upload HTTP status: {_upload_status}")

        # Create 1-year signed URL for private bucket
        signed_url_ep = f"{SUPABASE_URL}/storage/v1/object/sign/waste-images/{file_path}"
        sign_body = json.dumps({"expiresIn": 60 * 60 * 24 * 365}).encode("utf-8")
        sign_req = urllib.request.Request(signed_url_ep, data=sign_body, method="POST")
        sign_req.add_header("Authorization", f"Bearer {SUPABASE_KEY}")
        sign_req.add_header("apikey", SUPABASE_KEY)
        sign_req.add_header("Content-Type", "application/json")

        with urllib.request.urlopen(sign_req, timeout=_HTTP_TIMEOUT) as sign_resp:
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

        with urllib.request.urlopen(req, timeout=_HTTP_TIMEOUT) as resp:
            status_code = resp.status
            raw_body = resp.read().decode("utf-8")
            data = json.loads(raw_body)
            rows_count = len(data) if isinstance(data, list) else 0
            print(f"[REPORT DEBUG] GET Supabase status: {status_code}, rows returned: {rows_count}")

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
                        print("[REPORT DEBUG] Error formatting single Supabase report row:", row_err)
                return formatted
    except urllib.error.HTTPError as he:
        error_body = he.read().decode("utf-8")
        print(f"[REPORT DEBUG] GET Supabase failed with HTTP {he.code}: {error_body}")
        return None
    except Exception as e:
        print("[REPORT DEBUG] Server-side Supabase fetch reports exception:", e)
        return None
    return None


def save_report_to_supabase_server(report_data: dict):
    """Insert report record into Supabase PostgreSQL database server-side."""
    print(f"[REPORT DEBUG] POST inserting to Supabase URL: {SUPABASE_URL}/rest/v1/reports")
    print(f"[REPORT DEBUG] POST payload report ID: {report_data.get('id')}")
    try:
        url = f"{SUPABASE_URL}/rest/v1/reports"
        body = json.dumps([report_data]).encode("utf-8")
        req = urllib.request.Request(url, data=body, method="POST")
        req.add_header("Authorization", f"Bearer {SUPABASE_KEY}")
        req.add_header("apikey", SUPABASE_KEY)
        req.add_header("Content-Type", "application/json")
        req.add_header("Prefer", "resolution=merge-duplicates,return=representation")

        with urllib.request.urlopen(req, timeout=_HTTP_TIMEOUT) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            print(f"[REPORT DEBUG] POST insert status: {resp.status}")
            print(f"[REPORT DEBUG] POST inserted report ID: {report_data.get('id')}")
            return data[0] if data else report_data
    except urllib.error.HTTPError as he:
        error_body = he.read().decode("utf-8")
        print(f"[REPORT DEBUG] POST insert FAILED with HTTP {he.code}: {error_body}")
        return None
    except Exception as e:
        print(f"[REPORT DEBUG] POST insert Exception: {e}")
        return None


def update_report_in_supabase_server(report_id: str, updates: dict):
    """Update report record in Supabase PostgreSQL database server-side."""
    print(f"[COLLECT DEBUG] Supabase PATCH for report {report_id}, payload: {updates}")
    try:
        url = f"{SUPABASE_URL}/rest/v1/reports?id=eq.{urllib.parse.quote(report_id)}"
        body = json.dumps(updates).encode("utf-8")
        req = urllib.request.Request(url, data=body, method="PATCH")
        req.add_header("Authorization", f"Bearer {SUPABASE_KEY}")
        req.add_header("apikey", SUPABASE_KEY)
        req.add_header("Content-Type", "application/json")
        req.add_header("Prefer", "return=representation")

        with urllib.request.urlopen(req, timeout=_HTTP_TIMEOUT) as resp:
            raw = resp.read().decode("utf-8")
            data = json.loads(raw) if raw else []
            print(f"[COLLECT DEBUG] Supabase PATCH response status {resp.status}: {data}")
            return data[0] if isinstance(data, list) and len(data) > 0 else (data if data else updates)
    except urllib.error.HTTPError as he:
        error_body = he.read().decode("utf-8")
        print(f"[COLLECT DEBUG] Supabase PATCH failed with HTTP {he.code}: {error_body}")
        return None
    except Exception as e:
        print("[COLLECT DEBUG] Supabase PATCH exception:", e)
        return None


def save_driver_location_to_supabase_server(driver_id: str, location_data: dict):
    """Upsert driver location record into Supabase driver_locations table server-side."""
    try:
        url = f"{SUPABASE_URL}/rest/v1/driver_locations"
        body = json.dumps([location_data]).encode("utf-8")
        req = urllib.request.Request(url, data=body, method="POST")
        req.add_header("Authorization", f"Bearer {SUPABASE_KEY}")
        req.add_header("apikey", SUPABASE_KEY)
        req.add_header("Content-Type", "application/json")
        req.add_header("Prefer", "resolution=merge-duplicates,return=representation")

        with urllib.request.urlopen(req, timeout=_HTTP_TIMEOUT) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            print(f"[DRIVER DEBUG] Location updated in Supabase for driver {driver_id}: status {resp.status}")
            return data[0] if data else location_data
    except Exception as e:
        print(f"[DRIVER DEBUG] Supabase save driver location warning: {e}")
        return None


def fetch_active_drivers_from_supabase_server(heartbeat_timeout_seconds: int = 60):
    """Fetch all active drivers (is_online=true and last_seen recent) from Supabase."""
    try:
        cutoff_dt = datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(seconds=heartbeat_timeout_seconds)
        cutoff_iso = cutoff_dt.isoformat()

        url = f"{SUPABASE_URL}/rest/v1/driver_locations?is_online=eq.true&last_seen=gte.{urllib.parse.quote(cutoff_iso)}&order=last_seen.desc"
        req = urllib.request.Request(url, method="GET")
        req.add_header("Authorization", f"Bearer {SUPABASE_KEY}")
        req.add_header("apikey", SUPABASE_KEY)
        req.add_header("Content-Type", "application/json")

        with urllib.request.urlopen(req, timeout=_HTTP_TIMEOUT) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            if isinstance(data, list):
                active_drivers = []
                for row in data:
                    active_drivers.append({
                        "driverId": str(row.get("driver_id") or ""),
                        "driverName": str(row.get("driver_name") or "Driver"),
                        "latitude": safe_float(row.get("latitude")),
                        "longitude": safe_float(row.get("longitude")),
                        "accuracy": safe_float(row.get("accuracy"), None) if row.get("accuracy") is not None else None,
                        "heading": safe_float(row.get("heading"), None) if row.get("heading") is not None else None,
                        "speed": safe_float(row.get("speed"), None) if row.get("speed") is not None else None,
                        "lastSeen": str(row.get("last_seen") or row.get("updated_at") or ""),
                        "updatedAt": str(row.get("updated_at") or row.get("last_seen") or ""),
                        "isOnline": bool(row.get("is_online")),
                        "status": "Online",
                    })
                print(f"[DRIVER DEBUG] GET /drivers/active returning {len(active_drivers)} active drivers from Supabase")
                return active_drivers
    except Exception as e:
        print(f"[DRIVER DEBUG] Supabase fetch active drivers warning: {e}")
        return None
    return None


def set_driver_offline_in_supabase_server(driver_id: str):
    """Mark a driver offline in Supabase."""
    try:
        now_iso = datetime.datetime.now(datetime.timezone.utc).isoformat()
        url = f"{SUPABASE_URL}/rest/v1/driver_locations?driver_id=eq.{urllib.parse.quote(driver_id)}"
        body = json.dumps({
            "is_online": False,
            "updated_at": now_iso
        }).encode("utf-8")
        req = urllib.request.Request(url, data=body, method="PATCH")
        req.add_header("Authorization", f"Bearer {SUPABASE_KEY}")
        req.add_header("apikey", SUPABASE_KEY)
        req.add_header("Content-Type", "application/json")
        req.add_header("Prefer", "return=representation")

        with urllib.request.urlopen(req, timeout=_HTTP_TIMEOUT) as resp:
            print(f"[DRIVER DEBUG] Driver {driver_id} set offline in Supabase")
            return True
    except Exception as e:
        print(f"[DRIVER DEBUG] Supabase set driver offline warning: {e}")
        return False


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
        print(f"[REPORT DEBUG] GET returning reports: {len(supabase_reports)} from Supabase")
        return supabase_reports

    print("[REPORT DEBUG] GET Supabase returned None (failed). Checking SQLite fallback...")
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
    local_reports = [row_to_report(row) for row in rows]
    print(f"[REPORT DEBUG] GET returning reports: {len(local_reports)} from SQLite fallback")
    return local_reports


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
    _t0 = _time_module.time()
    print(f"REPORT STEP 1: Firebase verification started")
    auth_user = verify_firebase_auth_token(request)
    print(f"REPORT STEP 1 done: {_time_module.time()-_t0:.2f}s  auth_user={bool(auth_user)}")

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
    _t_img = _time_module.time()
    image_is_base64 = report.image and report.image.startswith("data:")
    print(f"REPORT STEP 2: Image decoding started  base64={image_is_base64}  approx_len={len(report.image or '')//1024}KB")
    final_image_url = report.image if not image_is_base64 else None  # do not persist raw base64

    if image_is_base64:
        print(f"REPORT STEP 3: Supabase Storage upload started")
        _t_upload = _time_module.time()
        uploaded_url = upload_image_to_supabase_server(report_id, report.image, report.imageName or "waste_photo.jpg")
        print(f"REPORT STEP 4: Storage upload completed  elapsed={_time_module.time()-_t_upload:.2f}s  url_ok={bool(uploaded_url)}")
        if uploaded_url:
            final_image_url = uploaded_url
    else:
        print(f"REPORT STEP 3: No base64 image, skipping Storage upload")

    # Server-side insert row into Supabase PostgreSQL
    print(f"REPORT STEP 5: Supabase database insert started")
    _t_db = _time_module.time()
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
        "detections": report.detections or [],  # JSONB column: send native list, NOT json.dumps string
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
    print(f"REPORT STEP 6: Database insert completed  elapsed={_time_module.time()-_t_db:.2f}s")

    # Local SQLite backup (store image URL only — never re-persist raw base64)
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
        final_image_url,       # URL only, not base64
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
    conn.close()

    print(f"REPORT STEP 7: Response preparation  total_elapsed={_time_module.time()-_t0:.2f}s")
    return {
        "id": report_id,
        "createdAt": created_at,
        "image": final_image_url,
        "imageName": report.imageName or "waste_photo.jpg",
        "location": {
            "latitude": float(report.location.latitude),
            "longitude": float(report.location.longitude),
            "accuracy": float(report.location.accuracy) if report.location.accuracy is not None else None,
        },
        "category": report.category or "Unknown",
        "confidence": float(report.confidence or 0),
        "objectCount": int(report.objectCount or 0),
        "detections": report.detections or [],
        "severity": report.severity or "Low",
        "severityReason": report.severityReason or "",
        "description": report.description or "",
        "userId": user_id,
        "reporterName": reporter_name or "Citizen User",
        "assignedDriverId": report.assignedDriverId or None,
        "verificationStatus": secure_verification_status,
        "status": secure_status,
        "cleanPoints": secure_clean_points,
        "pointsAwarded": secure_points_awarded,
        "verifiedAt": None,
        "collectedAt": None,
    }


@app.patch("/reports/{report_id}")
def update_report(report_id: str, updates: ReportUpdateSchema, request: Request):
    """Update report status / verification status in shared database with role authorization."""
    print(f"[COLLECT DEBUG] Incoming update for report_id={report_id}: {updates.dict(exclude_unset=True)}")
    auth_user = verify_firebase_auth_token(request)

    # 1. Fetch from Supabase PostgreSQL first (authoritative shared database)
    existing = fetch_single_report_from_supabase_server(report_id)
    if existing:
        print(f"[COLLECT DEBUG] Existing report found in Supabase: {report_id}")
    else:
        # 2. Fallback to local SQLite if Supabase was unavailable or didn't have it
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
        if row:
            existing = row_to_report(row)
            print(f"[COLLECT DEBUG] Existing report found in SQLite fallback: {report_id}")

    if not existing:
        print(f"[COLLECT DEBUG] Report {report_id} not found in Supabase or SQLite")
        raise HTTPException(status_code=404, detail="Report not found")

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
            raise HTTPException(
                status_code=403,
                detail="Permission denied: Only municipal staff and admins can verify reports and award CleanPoints."
            )

    new_status = updates.status if updates.status is not None else existing.get("status", "reported")
    new_ver_status = updates.verificationStatus if updates.verificationStatus is not None else existing.get("verificationStatus", "pending")
    new_verified_at = updates.verifiedAt if updates.verifiedAt is not None else existing.get("verifiedAt")
    new_collected_at = updates.collectedAt if updates.collectedAt is not None else existing.get("collectedAt")
    new_assigned_driver = updates.assignedDriverId if updates.assignedDriverId is not None else existing.get("assignedDriverId")
    new_points = updates.cleanPoints if updates.cleanPoints is not None else existing.get("cleanPoints", 0)
    new_awarded = updates.pointsAwarded if updates.pointsAwarded is not None else existing.get("pointsAwarded", False)
    now_iso = datetime.datetime.now(datetime.timezone.utc).isoformat()

    # Server-side update in Supabase PostgreSQL
    supabase_updates = {
        "status": new_status,
        "verification_status": new_ver_status,
        "verified_at": new_verified_at,
        "collected_at": new_collected_at,
        "assigned_driver_id": new_assigned_driver,
        "clean_points": int(new_points or 0),
        "points_awarded": bool(new_awarded),
        "updated_at": now_iso,
    }
    update_report_in_supabase_server(report_id, supabase_updates)

    # Local SQLite backup (upsert)
    try:
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        loc = existing.get("location", {}) if isinstance(existing.get("location"), dict) else {}
        cursor.execute("""
            INSERT OR REPLACE INTO reports (
                id, createdAt, image, imageName, latitude, longitude, accuracy,
                category, confidence, objectCount, detections, severity, severityReason,
                description, userId, reporterName, verificationStatus, status,
                cleanPoints, pointsAwarded, verifiedAt, collectedAt, assignedDriverId
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            existing["id"],
            existing.get("createdAt") or now_iso,
            existing.get("image"),
            existing.get("imageName") or "waste_photo.jpg",
            loc.get("latitude", 0.0),
            loc.get("longitude", 0.0),
            loc.get("accuracy"),
            existing.get("category", "Unknown"),
            existing.get("confidence", 0.0),
            existing.get("objectCount", 0),
            json.dumps(existing.get("detections") or []),
            existing.get("severity", "Low"),
            existing.get("severityReason", ""),
            existing.get("description", ""),
            existing.get("userId", ""),
            existing.get("reporterName", "Citizen User"),
            new_ver_status,
            new_status,
            int(new_points or 0),
            1 if new_awarded else 0,
            new_verified_at,
            new_collected_at,
            new_assigned_driver,
        ))
        conn.commit()
        conn.close()
    except Exception as sql_err:
        print("[COLLECT DEBUG] SQLite backup update warning:", sql_err)

    return {
        **existing,
        "status": new_status,
        "verificationStatus": new_ver_status,
        "verifiedAt": new_verified_at,
        "collectedAt": new_collected_at,
        "assignedDriverId": new_assigned_driver,
        "cleanPoints": int(new_points or 0),
        "pointsAwarded": bool(new_awarded),
    }


# =========================================================
# DRIVER PRESENCE & LIVE GPS TRACKING ENDPOINTS
# =========================================================

class DriverLocationSchema(BaseModel):
    latitude: float
    longitude: float
    accuracy: Optional[float] = None
    heading: Optional[float] = None
    speed: Optional[float] = None
    driverName: Optional[str] = "Driver"
    isOnline: Optional[bool] = True


@app.put("/drivers/{driver_id}/location")
def update_driver_location(driver_id: str, payload: DriverLocationSchema, request: Request):
    """Update driver's live GPS coordinates and heartbeat."""
    now_iso = datetime.datetime.now(datetime.timezone.utc).isoformat()

    supabase_data = {
        "driver_id": driver_id,
        "driver_name": payload.driverName or "Driver",
        "latitude": float(payload.latitude),
        "longitude": float(payload.longitude),
        "accuracy": float(payload.accuracy) if payload.accuracy is not None else None,
        "heading": float(payload.heading) if payload.heading is not None else None,
        "speed": float(payload.speed) if payload.speed is not None else None,
        "last_seen": now_iso,
        "is_online": bool(payload.isOnline if payload.isOnline is not None else True),
        "updated_at": now_iso,
    }
    save_driver_location_to_supabase_server(driver_id, supabase_data)

    # Local SQLite backup
    try:
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        cursor.execute("""
            INSERT OR REPLACE INTO driver_locations (
                driver_id, driver_name, latitude, longitude, accuracy,
                heading, speed, last_seen, is_online, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            driver_id,
            payload.driverName or "Driver",
            payload.latitude,
            payload.longitude,
            payload.accuracy,
            payload.heading,
            payload.speed,
            now_iso,
            1 if payload.isOnline else 0,
            now_iso,
        ))
        conn.commit()
        conn.close()
    except Exception as e:
        print(f"[DRIVER DEBUG] SQLite driver location update error: {e}")

    return {
        "driverId": driver_id,
        "driverName": payload.driverName or "Driver",
        "latitude": payload.latitude,
        "longitude": payload.longitude,
        "accuracy": payload.accuracy,
        "heading": payload.heading,
        "speed": payload.speed,
        "lastSeen": now_iso,
        "updatedAt": now_iso,
        "isOnline": bool(payload.isOnline if payload.isOnline is not None else True),
        "status": "Online" if (payload.isOnline is not False) else "Offline",
    }


@app.get("/drivers/active")
def get_active_drivers():
    """Retrieve all active/online drivers who sent a heartbeat within the last 60 seconds."""
    active_drivers = fetch_active_drivers_from_supabase_server(heartbeat_timeout_seconds=60)
    if active_drivers is not None:
        return active_drivers

    # SQLite fallback
    try:
        cutoff_dt = datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(seconds=60)
        cutoff_iso = cutoff_dt.isoformat()
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        cursor.execute("""
            SELECT driver_id, driver_name, latitude, longitude, accuracy,
                   heading, speed, last_seen, is_online, updated_at
            FROM driver_locations
            WHERE is_online = 1 AND last_seen >= ?
            ORDER BY last_seen DESC
        """, (cutoff_iso,))
        rows = cursor.fetchall()
        conn.close()
        return [
            {
                "driverId": r[0],
                "driverName": r[1] or "Driver",
                "latitude": r[2],
                "longitude": r[3],
                "accuracy": r[4],
                "heading": r[5],
                "speed": r[6],
                "lastSeen": r[7],
                "updatedAt": r[9],
                "isOnline": bool(r[8]),
                "status": "Online",
            }
            for r in rows
        ]
    except Exception as e:
        print(f"[DRIVER DEBUG] SQLite active drivers query error: {e}")
        return []


@app.post("/drivers/{driver_id}/offline")
def set_driver_offline(driver_id: str):
    """Explicitly mark a driver as offline upon logout or session end."""
    set_driver_offline_in_supabase_server(driver_id)
    try:
        now_iso = datetime.datetime.now(datetime.timezone.utc).isoformat()
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        cursor.execute("""
            UPDATE driver_locations
            SET is_online = 0, updated_at = ?
            WHERE driver_id = ?
        """, (now_iso, driver_id))
        conn.commit()
        conn.close()
    except Exception as e:
        print(f"[DRIVER DEBUG] SQLite set offline error: {e}")

    return {"status": "success", "driverId": driver_id, "isOnline": False}