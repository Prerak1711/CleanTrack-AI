from pathlib import Path
from fastapi import FastAPI, File, UploadFile, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from PIL import Image
from ultralytics import YOLO
import io
import sys

from backend.services.geolocation import geolocation_service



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

        # Allow deployed frontend for now.
        # We can replace this with the exact Vercel URL later.
        "*",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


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
# LOCATION RESOLVE ENDPOINT
# =========================================================

class LocationResolveRequest(BaseModel):
    latitude: float
    longitude: float


@app.post("/location/resolve")
def resolve_location(req: LocationResolveRequest):
    try:
        return geolocation_service.resolve_location(
            latitude=req.latitude,
            longitude=req.longitude
        )
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )
