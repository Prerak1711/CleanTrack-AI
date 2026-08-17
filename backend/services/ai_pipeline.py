import os
import io
import json
import base64
import time
import asyncio
import urllib.request
import urllib.error
from typing import Dict, Any, List, Optional
from PIL import Image

# =========================================================
# CONFIGURATION & CONSTANTS
# =========================================================

# Model class names corresponding to the 18 classes in best.pt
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

HIGH_RISK_WASTE = {
    "Broken-glass",
    "Cigarette",
}

SCENE_TYPE_MAPPINGS = {
    "clean": "Clean / No Waste",
    "normal_waste": "Litter & Waste Items",
    "scattered_waste": "Scattered Street Waste",
    "overflowing_bin": "Overflowing Garbage Bin",
    "garbage_accumulation": "Garbage Pile / Accumulation",
    "roadside_dumping": "Roadside Waste Dumping",
    "unknown": "Mixed Waste",
}

# =========================================================
# HELPER: GET GEMINI API KEY
# =========================================================

def get_gemini_api_key() -> Optional[str]:
    """Retrieve the Gemini API key from environment variables or .env files."""
    key = os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY") or os.environ.get("VITE_GEMINI_API_KEY")
    if key and key.strip():
        return key.strip()
    
    # Try reading from root or backend .env if not loaded into env
    for env_path in [
        os.path.join(os.path.dirname(__file__), "..", ".env"),
        os.path.join(os.path.dirname(__file__), "..", "..", ".env"),
    ]:
        if os.path.exists(env_path):
            try:
                with open(env_path, "r", encoding="utf-8") as f:
                    for line in f:
                        line = line.strip()
                        if line.startswith("#") or "=" not in line:
                            continue
                        k, v = line.split("=", 1)
                        k = k.strip()
                        v = v.strip().strip("'\"")
                        if k in ("GEMINI_API_KEY", "GOOGLE_API_KEY", "VITE_GEMINI_API_KEY") and v:
                            return v
            except Exception:
                pass

    return None


# =========================================================
# STAGE 1: YOLO INFERENCE & SEVERITY
# =========================================================

def calculate_yolo_severity(detections: List[Dict[str, Any]], image_width: int, image_height: int) -> Dict[str, Any]:
    """Calculate realistic waste severity based on object count, physical image coverage, and density."""
    if not detections:
        return {
            "severity": "Low",
            "severityScore": 0,
            "reason": "No waste objects detected by YOLO."
        }

    object_count = len(detections)
    image_area = max(1, image_width * image_height)
    total_waste_area = 0
    hazard_objects = []

    for d in detections:
        x1, y1, x2, y2 = d["box"]
        w = max(0, x2 - x1)
        h = max(0, y2 - y1)
        total_waste_area += (w * h)
        if d.get("className") in ["hazardous_waste", "medical_waste", "chemical_waste"]:
            hazard_objects.append(d["className"])

    coverage = total_waste_area / image_area
    severity_score = 0

    # 1. Object Count Weighting (realistic municipal scale)
    if object_count >= 15:
        severity_score += 40
    elif object_count >= 8:
        severity_score += 25
    elif object_count >= 4:
        severity_score += 15
    elif object_count >= 2:
        severity_score += 10
    else:
        severity_score += 5

    # 2. Visual Coverage Weighting (volume / physical size of waste)
    if coverage >= 0.45:
        severity_score += 50
    elif coverage >= 0.25:
        severity_score += 35
    elif coverage >= 0.10:
        severity_score += 20
    else:
        severity_score += 5

    # 3. Hazardous items bonus
    if hazard_objects:
        severity_score += 30

    severity_score = min(severity_score, 100)

    # Realistic Severity Thresholds:
    # High (>= 65): Massive accumulation, overflowing piles, or heavy dumping
    # Medium (30 - 64): Moderate scattered litter or multi-item clusters
    # Low (< 30): Small individual litter items (1-4 pieces)
    if severity_score >= 65:
        severity = "High"
        reason = f"High volume waste accumulation ({object_count} items, {round(coverage * 100)}% coverage)."
    elif severity_score >= 30 or object_count >= 6:
        severity = "Medium"
        reason = f"Moderate scattered litter ({object_count} items, {round(coverage * 100)}% coverage)."
    else:
        severity = "Low"
        reason = f"Small isolated waste detected ({object_count} item{'s' if object_count != 1 else ''})."

    return {
        "severity": severity,
        "severityScore": severity_score,
        "reason": reason
    }


def run_yolo_stage(model: Any, image: Image.Image) -> Dict[str, Any]:
    """Execute Stage 1 YOLO detection on the input image."""
    t_start = time.time()
    orig_w, orig_h = image.size

    # Resize to 640 for fast CPU inference
    yolo_input = image
    if orig_w > 640 or orig_h > 640:
        scale = 640 / max(orig_w, orig_h)
        new_w = int(orig_w * scale)
        new_h = int(orig_h * scale)
        yolo_input = image.resize((new_w, new_h), Image.LANCZOS)

    results = model.predict(
        source=yolo_input,
        conf=0.15,
        device="cpu",
        verbose=False,
    )

    result = results[0]
    detections = []

    if result.boxes is not None:
        for box in result.boxes:
            class_id = int(box.cls[0])
            confidence = float(box.conf[0])
            xyxy = [float(v) for v in box.xyxy[0].tolist()]

            # Scale box back to original dimensions if resized
            if yolo_input.size != (orig_w, orig_h):
                scale_x = orig_w / yolo_input.width
                scale_y = orig_h / yolo_input.height
                xyxy = [
                    xyxy[0] * scale_x,
                    xyxy[1] * scale_y,
                    xyxy[2] * scale_x,
                    xyxy[3] * scale_y,
                ]

            class_name = CLASS_NAMES[class_id] if 0 <= class_id < len(CLASS_NAMES) else "Unknown"

            detections.append({
                "classId": class_id,
                "className": class_name,
                "confidence": round(confidence, 3),
                "box": [round(v, 1) for v in xyxy]
            })

    detections.sort(key=lambda item: item["confidence"], reverse=True)
    yolo_severity = calculate_yolo_severity(detections, orig_w, orig_h)
    
    top_confidence = detections[0]["confidence"] if detections else 0.0
    primary_category = detections[0]["className"] if detections else "No waste detected"
    waste_types = list(dict.fromkeys(d["className"] for d in detections))

    elapsed = round(time.time() - t_start, 3)
    return {
        "detections": detections,
        "object_count": len(detections),
        "confidence": top_confidence,
        "category": primary_category,
        "waste_types": waste_types,
        "severity": yolo_severity["severity"],
        "severityScore": yolo_severity["severityScore"],
        "severityReason": yolo_severity["reason"],
        "elapsed_seconds": elapsed,
        "waste_detected": len(detections) > 0,
    }


# =========================================================
# STAGE 2: GEMINI VISION SCENE VERIFICATION
# =========================================================

# Fast cache for working Gemini endpoint to eliminate model discovery on every call
_WORKING_GEMINI_ENDPOINT = None

def _call_gemini_vision_api(image_bytes: bytes, api_key: str) -> Dict[str, Any]:
    """Call Google Gemini Vision API to verify the overall waste scene with cached fast endpoint."""
    global _WORKING_GEMINI_ENDPOINT
    t_start = time.time()
    
    # Compress/resize image for efficient network transfer
    try:
        pil_img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
        if pil_img.width > 800 or pil_img.height > 800:
            scale = 800 / max(pil_img.width, pil_img.height)
            pil_img = pil_img.resize((int(pil_img.width * scale), int(pil_img.height * scale)), Image.LANCZOS)
        
        buf = io.BytesIO()
        pil_img.save(buf, format="JPEG", quality=80)
        b64_image = base64.b64encode(buf.getvalue()).decode("utf-8")
    except Exception:
        b64_image = base64.b64encode(image_bytes).decode("utf-8")

    prompt = (
        "You are the AI Vision and Object Classifier for CleanTrack AI, a municipal civic waste management platform.\n"
        "Analyze this image carefully to:\n"
        "1. Determine if visible waste, litter, garbage, or dumping is present.\n"
        "2. Accurately identify the exact object kind / primary waste type (e.g. 'Plastic Bottle', 'Cardboard Packaging', 'Organic / Food Waste', 'Beverage Can', 'Plastic Bag / Wrapper', 'Glass Bottle', 'Construction Debris', 'Electronic Waste', 'Mixed Litter', 'Overflowing Bin').\n"
        "3. List specifically identified items and material categories.\n\n"
        "Return STRICT JSON adhering to this exact schema:\n"
        "{\n"
        '  "waste_present": true or false,\n'
        '  "primary_waste_type": "Specific name of primary waste item/kind (e.g. Plastic Bottle, Organic Waste, Cardboard Box, Metal Can)",\n'
        '  "scene_type": "clean" | "normal_waste" | "scattered_waste" | "overflowing_bin" | "garbage_accumulation" | "roadside_dumping" | "unknown",\n'
        '  "severity": "low" | "medium" | "high",\n'
        '  "waste_categories": ["Plastic", "Organic", "Paper", "Metal", "Glass", "E-Waste", "Debris"],\n'
        '  "detected_items": ["list of specifically identified items, e.g. PET water bottle, chip packet, apple core"],\n'
        '  "scene_confidence": integer between 0 and 100,\n'
        '  "reason": "concise explanation of scene findings (1-2 sentences)",\n'
        '  "is_valid_report": true or false\n'
        "}\n\n"
        "CRITICAL RULES:\n"
        "1. If the photo shows a clean road, clean street, normal room, selfie, person, animal, vehicle, building, or non-waste items, set waste_present=false, primary_waste_type='None', scene_type='clean', severity='low', scene_confidence=95, is_valid_report=false.\n"
        "2. Severity standards:\n"
        "   - 'low': Small/minor isolated litter (1 to 4 items, e.g. a cup, plastic wrapper, water bottle, paper bag).\n"
        "   - 'medium': Moderate scattered litter (5 to 10 items) or a full street trash can.\n"
        "   - 'high': Large overflowing dumps, massive roadside waste mounds, hazardous chemical/biohazard spills, or heavy street-blocking garbage.\n"
        "3. Accurately identify the object type (e.g., distinguish between plastic packaging vs cardboard vs organic food waste).\n"
        "4. Return ONLY the raw JSON object with NO markdown formatting or commentary."
    )

    # Dynamic Model Discovery + Comprehensive Fallback List
    endpoints_to_try = [
        ("v1beta", "gemini-1.5-flash"),
        ("v1beta", "gemini-2.0-flash"),
        ("v1beta", "gemini-1.5-flash-8b"),
        ("v1beta", "gemini-2.5-flash"),
        ("v1beta", "gemini-1.5-flash-latest"),
        ("v1beta", "gemini-1.5-pro"),
        ("v1", "gemini-1.5-flash"),
        ("v1", "gemini-pro-vision"),
    ]

    # Prioritize cached working endpoint if available
    if _WORKING_GEMINI_ENDPOINT and _WORKING_GEMINI_ENDPOINT in endpoints_to_try:
        endpoints_to_try = [_WORKING_GEMINI_ENDPOINT] + [e for e in endpoints_to_try if e != _WORKING_GEMINI_ENDPOINT]
    elif not _WORKING_GEMINI_ENDPOINT:
        # Query ListModels once to discover supported models for this specific API key
        try:
            list_url = f"https://generativelanguage.googleapis.com/v1beta/models?key={api_key}"
            with urllib.request.urlopen(urllib.request.Request(list_url), timeout=3) as list_res:
                list_data = json.loads(list_res.read().decode("utf-8"))
                discovered = []
                for m in list_data.get("models", []):
                    m_name = m.get("name", "").replace("models/", "")
                    methods = m.get("supportedGenerationMethods", [])
                    if "generateContent" in methods and "gemini" in m_name.lower():
                        discovered.append(("v1beta", m_name))
                if discovered:
                    endpoints_to_try = discovered + endpoints_to_try
        except Exception:
            pass

    last_error = None

    for api_version, model_name in endpoints_to_try:
        url = f"https://generativelanguage.googleapis.com/{api_version}/models/{model_name}:generateContent?key={api_key}"
        payload = {
            "contents": [
                {
                    "parts": [
                        {"text": prompt},
                        {
                            "inline_data": {
                                "mime_type": "image/jpeg",
                                "data": b64_image
                            }
                        }
                    ]
                }
            ],
            "generationConfig": {
                "temperature": 0.1,
                "response_mime_type": "application/json"
            }
        }

        try:
            req_data = json.dumps(payload).encode("utf-8")
            req = urllib.request.Request(url, data=req_data, method="POST")
            req.add_header("Content-Type", "application/json")

            with urllib.request.urlopen(req, timeout=10) as response:
                res_body = response.read().decode("utf-8")
                res_json = json.loads(res_body)

                candidates = res_json.get("candidates", [])
                if candidates:
                    content_parts = candidates[0].get("content", {}).get("parts", [])
                    if content_parts:
                        raw_text = content_parts[0].get("text", "").strip()
                        # Clean any accidental markdown code blocks
                        if raw_text.startswith("```"):
                            lines = raw_text.splitlines()
                            raw_text = "\n".join([l for l in lines if not l.startswith("```")])
                        
                        parsed = json.loads(raw_text)
                        parsed["elapsed_seconds"] = round(time.time() - t_start, 3)
                        parsed["model_used"] = f"{api_version}/{model_name}"
                        _WORKING_GEMINI_ENDPOINT = (api_version, model_name)
                        return parsed
        except urllib.error.HTTPError as http_err:
            try:
                err_detail = http_err.read().decode("utf-8")
                last_error = f"HTTP {http_err.code} ({http_err.reason}): {err_detail}"
            except Exception:
                last_error = f"HTTP {http_err.code}: {http_err.reason}"
            if http_err.code == 429:
                time.sleep(0.3)
                continue
        except Exception as e:
            last_error = str(e)
            continue

    raise RuntimeError(f"All Gemini Vision models failed. Last error: {last_error}")


async def run_gemini_stage(image_bytes: bytes) -> Dict[str, Any]:
    """Async wrapper for Stage 2 Gemini Vision scene verification with graceful fallback."""
    api_key = get_gemini_api_key()
    if not api_key:
        return {
            "available": False,
            "error": "No GEMINI_API_KEY found in environment.",
            "reason": "AI scene verification unavailable (API key not configured)."
        }

    try:
        loop = asyncio.get_event_loop()
        gemini_result = await loop.run_in_executor(None, _call_gemini_vision_api, image_bytes, api_key)
        gemini_result["available"] = True
        return gemini_result
    except Exception as err:
        print(f"[AI PIPELINE] Gemini Vision error: {err}")
        return {
            "available": False,
            "error": str(err),
            "reason": "AI scene verification unavailable."
        }


# =========================================================
# STAGE 3: DECISION FUSION & VERIFICATION PIPELINE
# =========================================================

async def verify_waste_two_stage(model: Any, image: Image.Image, raw_image_bytes: bytes) -> Dict[str, Any]:
    """
    Execute the Two-Stage AI Verification Pipeline concurrently:
    1. YOLO (Object Detection & Bounding Boxes) - runs in background thread
    2. Gemini Vision (Full Scene & Context Verification) - runs in parallel
    3. Decision Fusion Logic
    """
    t_total_start = time.time()
    print(f"\n[AI PIPELINE] ══════════════════════════════════════════════════════")
    print(f"[AI PIPELINE] Initiating Two-Stage Concurrent Verification Pipeline...")

    # Run Stage 1 (YOLO) and Stage 2 (Gemini Vision) simultaneously in parallel
    loop = asyncio.get_event_loop()
    yolo_task = loop.run_in_executor(None, run_yolo_stage, model, image)
    gemini_task = run_gemini_stage(raw_image_bytes)

    yolo_result, gemini_result = await asyncio.gather(yolo_task, gemini_task)

    print(f"[AI PIPELINE] STAGE 1 (YOLO): {yolo_result['object_count']} objects | top='{yolo_result['category']}' ({round(yolo_result['confidence']*100)}%) | severity={yolo_result['severity']} | time={yolo_result['elapsed_seconds']}s")
    
    if gemini_result.get("available"):
        wp = gemini_result.get("waste_present", False)
        st = gemini_result.get("scene_type", "unknown")
        sc = gemini_result.get("scene_confidence", 0)
        sev = gemini_result.get("severity", "low")
        print(f"[AI PIPELINE] STAGE 2 (GEMINI): waste_present={wp} | scene='{st}' | conf={sc}% | severity={sev} | time={gemini_result.get('elapsed_seconds', 0)}s")
    else:
        print(f"[AI PIPELINE] STAGE 2 (GEMINI): UNAVAILABLE ({gemini_result.get('error', 'unknown error')}). Fallback to YOLO.")

    # Stage 3: Decision Fusion
    verified = False
    waste_detected = False
    scene_type = "unknown"
    severity = "Low"
    severity_score = 0
    confidence = yolo_result["confidence"]
    scene_confidence = 0
    category = "No waste detected"
    waste_categories = []
    reason = "No reportable waste was identified."
    verification_source = "Vision AI"

    if gemini_result.get("available"):
        waste_present = bool(gemini_result.get("waste_present", False))
        is_valid_report = bool(gemini_result.get("is_valid_report", False))
        scene_type = str(gemini_result.get("scene_type", "unknown")).lower()
        scene_confidence = int(gemini_result.get("scene_confidence", 80))
        gemini_severity = str(gemini_result.get("severity", "low")).capitalize()
        gemini_reason = gemini_result.get("reason", "")
        waste_categories = gemini_result.get("waste_categories", [])

        # RULE 1 & 4: False Positive Rule — If Gemini says no waste, Gemini wins
        if not waste_present or not is_valid_report or scene_type == "clean":
            verified = False
            waste_detected = False
            category = "No waste detected"
            severity = "Low"
            severity_score = 0
            confidence = scene_confidence / 100.0 if scene_confidence > 0 else 0.0
            reason = gemini_reason or "The image does not appear to contain reportable waste."
            verification_source = "Vision AI"
            print(f"[AI PIPELINE] DECISION: REJECTED (Gemini determined scene is clean / false-positive).")

        # RULE 2 & 3: Valid Waste Scene
        elif waste_present and (scene_confidence >= 70 or scene_type in ["overflowing_bin", "garbage_accumulation", "roadside_dumping"]):
            verified = True
            waste_detected = True

            # Determine accurate object kind & human-readable category
            gemini_primary = str(gemini_result.get("primary_waste_type") or "").strip()
            
            if scene_type in ["overflowing_bin", "garbage_accumulation", "roadside_dumping"] and scene_type in SCENE_TYPE_MAPPINGS:
                category = SCENE_TYPE_MAPPINGS[scene_type]
            elif gemini_primary and gemini_primary.lower() not in ["none", "unknown", "clean", ""]:
                category = gemini_primary
            elif yolo_result["waste_detected"] and yolo_result["category"] not in ["Unknown", "Unlabeled-litter", "Other-litter"]:
                category = yolo_result["category"]
            elif waste_categories:
                category = f"{waste_categories[0].capitalize()} Waste"
            else:
                category = "Mixed Municipal Waste"

            # Determine realistic severity
            if (scene_type in ["overflowing_bin", "garbage_accumulation", "roadside_dumping"] and (gemini_severity == "High" or yolo_result["severity"] == "High")) or (yolo_result["severity"] == "High" and gemini_severity == "High"):
                severity = "High"
                severity_score = max(80, yolo_result["severityScore"])
            elif (yolo_result["object_count"] <= 4 and yolo_result["severity"] == "Low" and gemini_severity != "High") or (scene_type == "normal_waste" and yolo_result["severity"] == "Low"):
                severity = "Low"
                severity_score = max(15, yolo_result["severityScore"])
            elif gemini_severity == "Medium" or yolo_result["severity"] == "Medium" or yolo_result["object_count"] >= 5:
                severity = "Medium"
                severity_score = max(45, yolo_result["severityScore"])
            else:
                severity = "Low"
                severity_score = max(15, yolo_result["severityScore"])

            confidence = max(yolo_result["confidence"], scene_confidence / 100.0)
            reason = gemini_reason or f"AI verified {category.lower()} requiring municipal attention."

            if yolo_result["waste_detected"]:
                verification_source = "Dual-Engine AI"
                print(f"[AI PIPELINE] DECISION: ACCEPTED (YOLO and Gemini agree on waste scene).")
            else:
                verification_source = "Dual-Engine AI"
                print(f"[AI PIPELINE] DECISION: ACCEPTED (Scene-level detection: {scene_type}).")

        else:
            # Low confidence scene
            verified = False
            waste_detected = False
            category = "Uncertain Waste Scene"
            severity = "Low"
            severity_score = 15
            reason = gemini_reason or "Low confidence detection. Please take a clearer photo."
            verification_source = "Vision AI"
            print(f"[AI PIPELINE] DECISION: REJECTED (Low confidence scene: {scene_confidence}%).")

    else:
        # Fallback to YOLO
        verified = yolo_result["waste_detected"] and yolo_result["confidence"] >= 0.25
        waste_detected = yolo_result["waste_detected"]
        scene_type = "unknown"
        severity = yolo_result["severity"] if verified else "Low"
        severity_score = yolo_result["severityScore"] if verified else 0
        category = yolo_result["category"] if verified else "No waste detected"
        confidence = yolo_result["confidence"]
        scene_confidence = int(round(confidence * 100))
        waste_categories = yolo_result["waste_types"]
        reason = yolo_result["severityReason"] if verified else "No waste detected above confidence threshold."
        verification_source = "Vision AI"
        print(f"[AI PIPELINE] DECISION: YOLO FALLBACK (verified={verified}, category='{category}').")

    total_elapsed = round(time.time() - t_total_start, 3)
    clean_points = 15 if severity == "High" else (10 if verified else 0)

    print(f"[AI PIPELINE] FINAL: verified={verified} | category='{category}' | severity={severity} ({severity_score}) | conf={round(confidence*100)}% | total_time={total_elapsed}s")
    print(f"[AI PIPELINE] ══════════════════════════════════════════════════════\n")

    # ── CLEANTRACK DEBUG BLOCK ─────────────────────────────────────────────────
    print("\n=== CLEANTRACK DEBUG ===")
    # YOLO detections: show every detected class + confidence
    if yolo_result["detections"]:
        yolo_det_strs = [
            f"{d['className']} ({round(d['confidence'] * 100)}%)"
            for d in yolo_result["detections"]
        ]
        print(f"YOLO detections: {', '.join(yolo_det_strs)}")
    else:
        print("YOLO detections: NONE (0 objects above confidence threshold)")

    # Gemini stage status
    gemini_available = bool(gemini_result.get("available"))
    gemini_model_used = gemini_result.get("model_used", "N/A")
    print(f"Gemini API called: {'YES' if gemini_available else 'NO'}")
    print(f"Gemini model used: {gemini_model_used if gemini_available else 'N/A — skipped'}")

    # Gemini raw response (safe — no API key included)
    if gemini_available:
        _safe_raw = {
            k: v for k, v in gemini_result.items()
            if k not in ("model_used", "elapsed_seconds")
        }
        print(f"Gemini raw response: {json.dumps(_safe_raw, ensure_ascii=False)}")
    else:
        _gemini_err = gemini_result.get("error", "No GEMINI_API_KEY found in environment.")
        print(f"Gemini raw response: UNAVAILABLE — {_gemini_err}")

    # Gemini parsed fields
    print(f"Gemini waste_present: {gemini_result.get('waste_present', 'N/A (unavailable)')}")
    print(f"Gemini scene_type: {gemini_result.get('scene_type', 'N/A (unavailable)')}")
    print(f"Gemini scene_confidence: {gemini_result.get('scene_confidence', 'N/A (unavailable)')}")

    # Fusion outcome
    print(f"Fusion verified: {verified}")

    # Rejection reason (only meaningful when rejected)
    if not verified:
        if not gemini_available:
            _fusion_rejection = f"YOLO confidence too low ({round(yolo_result['confidence'] * 100)}% < 25% threshold)"
        elif gemini_result.get("scene_type") == "clean":
            _fusion_rejection = f"Gemini classified scene as 'clean' (waste_present={gemini_result.get('waste_present')}, is_valid_report={gemini_result.get('is_valid_report')})"
        elif not gemini_result.get("waste_present"):
            _fusion_rejection = f"Gemini: waste_present=False (reason: {gemini_result.get('reason', 'no reason given')})"
        elif not gemini_result.get("is_valid_report"):
            _fusion_rejection = f"Gemini: is_valid_report=False (scene_confidence={gemini_result.get('scene_confidence')}%)"
        else:
            _fusion_rejection = f"Scene confidence below 70% threshold (got {scene_confidence}%)"
        print(f"Fusion rejection reason: {_fusion_rejection}")
    else:
        print(f"Fusion rejection reason: N/A (report accepted)")

    print("========================\n")
    # ── END CLEANTRACK DEBUG BLOCK ────────────────────────────────────────────

    return {
        "success": True,
        "verified": verified,
        "wasteDetected": waste_detected,
        "waste_detected": waste_detected,
        "sceneType": scene_type,
        "severity": severity,
        "severityScore": severity_score,
        "severityReason": reason,
        "objectsDetected": yolo_result["detections"],
        "detections": yolo_result["detections"],
        "objectCount": yolo_result["object_count"],
        "yoloConfidence": yolo_result["confidence"],
        "sceneConfidence": scene_confidence,
        "confidence": round(confidence, 3),
        "wasteCategories": waste_categories if waste_categories else yolo_result["waste_types"],
        "wasteTypes": waste_categories if waste_categories else yolo_result["waste_types"],
        "category": category,
        "primaryWasteType": gemini_result.get("primary_waste_type") if gemini_result.get("available") else category,
        "detectedItems": gemini_result.get("detected_items", []) if gemini_result.get("available") else [category],
        "reason": reason,
        "verificationSource": verification_source,
        "is_valid_report": verified,
        "clean_points": clean_points,
        "processingTime": total_elapsed,
        "geminiResult": gemini_result if gemini_result.get("available") else None,
        "yoloResult": {
            "objectCount": yolo_result["object_count"],
            "topCategory": yolo_result["category"],
            "confidence": yolo_result["confidence"],
            "severity": yolo_result["severity"],
            "time": yolo_result["elapsed_seconds"]
        }
    }
