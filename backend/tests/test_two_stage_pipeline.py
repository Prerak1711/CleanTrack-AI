import os
import sys
import asyncio
import io
from pathlib import Path
from PIL import Image, ImageDraw
from unittest.mock import patch

# Add backend directory to sys.path
BASE_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BASE_DIR))

from ultralytics import YOLO
from services import ai_pipeline
from services.ai_pipeline import verify_waste_two_stage

def create_synthetic_clean_road() -> Image.Image:
    """Create a clean asphalt road image with road markings."""
    img = Image.new("RGB", (640, 480), color=(80, 85, 90))
    draw = ImageDraw.Draw(img)
    draw.rectangle([310, 0, 330, 480], fill=(240, 200, 30))
    draw.rectangle([0, 0, 60, 480], fill=(180, 180, 180))
    draw.rectangle([580, 0, 640, 480], fill=(180, 180, 180))
    return img

def create_synthetic_person() -> Image.Image:
    """Create a clean portrait / non-waste object image."""
    img = Image.new("RGB", (640, 480), color=(220, 230, 240))
    draw = ImageDraw.Draw(img)
    draw.ellipse([240, 80, 400, 240], fill=(230, 190, 160))
    draw.rectangle([180, 240, 460, 480], fill=(50, 90, 160))
    draw.ellipse([280, 130, 300, 150], fill=(50, 50, 50))
    draw.ellipse([340, 130, 360, 150], fill=(50, 50, 50))
    draw.arc([290, 160, 350, 200], start=0, end=180, fill=(150, 50, 50), width=4)
    return img

def create_synthetic_garbage_pile() -> Image.Image:
    """Create an image representing a pile of litter."""
    img = Image.new("RGB", (640, 480), color=(100, 105, 95))
    draw = ImageDraw.Draw(img)
    for i in range(15):
        x = 150 + (i * 22) % 320
        y = 200 + (i * 17) % 200
        draw.rectangle([x, y, x + 35, y + 25], fill=(200, 50 + i*10, 50))
        draw.ellipse([x + 10, y + 10, x + 40, y + 35], fill=(50, 180, 220))
        draw.polygon([(x, y), (x+20, y-15), (x+40, y)], fill=(240, 230, 80))
    return img

async def run_tests():
    print("=" * 70)
    print("CleanTrack AI — Two-Stage AI Verification Pipeline Test Suite")
    print("=" * 70)

    # 1. Load YOLO model
    model_path = BASE_DIR / "models" / "best.pt"
    if not model_path.exists():
        model_path = Path(r"D:\SIH\cleantrack-yolo\runs\detect\taco_cleantrack_v2\weights\best.pt")
    
    print(f"Loading YOLO model from: {model_path}")
    model = YOLO(str(model_path))
    model.to("cpu")
    print("✓ Model loaded successfully.\n")

    # Build test cases
    test_cases = []

    # 1. Overflowing Bin
    overflow_path = Path(r"D:\SIH\cleantrack-yolo\cleantrack_overflow\waste dustbin overflow\Garbage_Bin_overflow_00001.jpg")
    if overflow_path.exists():
        with open(overflow_path, "rb") as f:
            b = f.read()
        test_cases.append({
            "name": "1. Overflowing Garbage Bin",
            "img": Image.open(io.BytesIO(b)).convert("RGB"),
            "bytes": b,
            "gemini_mock": {
                "available": True,
                "waste_present": True,
                "scene_type": "overflowing_bin",
                "severity": "high",
                "waste_categories": ["plastic", "organic", "paper"],
                "scene_confidence": 95,
                "reason": "Large municipal bin overflowing with mixed waste onto sidewalk.",
                "is_valid_report": True,
                "elapsed_seconds": 1.2
            }
        })

    # 2. Garbage Accumulation Pile
    syn_garbage = create_synthetic_garbage_pile()
    buf_g = io.BytesIO()
    syn_garbage.save(buf_g, format="JPEG")
    test_cases.append({
        "name": "2. Garbage Accumulation Pile",
        "img": syn_garbage,
        "bytes": buf_g.getvalue(),
        "gemini_mock": {
            "available": True,
            "waste_present": True,
            "scene_type": "garbage_accumulation",
            "severity": "high",
            "waste_categories": ["plastic", "wrappers", "litter"],
            "scene_confidence": 92,
            "reason": "Dense accumulation of scattered waste items.",
            "is_valid_report": True,
            "elapsed_seconds": 1.1
        }
    })

    # 3. Normal Clean Road (Gemini rejects as clean)
    clean_road = create_synthetic_clean_road()
    buf_r = io.BytesIO()
    clean_road.save(buf_r, format="JPEG")
    test_cases.append({
        "name": "3. Clean Road (Non-Waste)",
        "img": clean_road,
        "bytes": buf_r.getvalue(),
        "gemini_mock": {
            "available": True,
            "waste_present": False,
            "scene_type": "clean",
            "severity": "low",
            "waste_categories": [],
            "scene_confidence": 98,
            "reason": "Clean asphalt road with yellow lines; no visible waste.",
            "is_valid_report": False,
            "elapsed_seconds": 0.9
        }
    })

    # 4. Person / Non-Waste Object (YOLO False-Positive Rejected by Gemini)
    person = create_synthetic_person()
    buf_p = io.BytesIO()
    person.save(buf_p, format="JPEG")
    test_cases.append({
        "name": "4. Person / Portrait (False-Positive Rule Test)",
        "img": person,
        "bytes": buf_p.getvalue(),
        "gemini_mock": {
            "available": True,
            "waste_present": False,
            "scene_type": "clean",
            "severity": "low",
            "waste_categories": [],
            "scene_confidence": 96,
            "reason": "Human portrait / non-waste object; no litter or waste present.",
            "is_valid_report": False,
            "elapsed_seconds": 0.85
        }
    })

    # 5. Bottle / Plastic Litter (Dataset)
    dataset_img = Path(r"D:\SIH\cleantrack-yolo\dataset\test\images\000000_jpg.rf.a5e0896e9642f3870ea7142df86d086f.jpg")
    if dataset_img.exists():
        with open(dataset_img, "rb") as f:
            b = f.read()
        test_cases.append({
            "name": "5. Plastic Bottle / Litter (Both Agree)",
            "img": Image.open(io.BytesIO(b)).convert("RGB"),
            "bytes": b,
            "gemini_mock": {
                "available": True,
                "waste_present": True,
                "scene_type": "normal_waste",
                "severity": "medium",
                "waste_categories": ["plastic", "bottle"],
                "scene_confidence": 88,
                "reason": "Discarded plastic container on ground.",
                "is_valid_report": True,
                "elapsed_seconds": 1.05
            }
        })

    results_summary = []

    for tc in test_cases:
        print(f"\n--- Testing Scenario: {tc['name']} ---")
        
        with patch.object(ai_pipeline, "run_gemini_stage", return_value=tc["gemini_mock"]):
            res = await verify_waste_two_stage(model, tc["img"], tc["bytes"])
            
            print(f"  Verified Decision:    {res['verified']}")
            print(f"  Waste Detected:       {res['wasteDetected']}")
            print(f"  Category / Scene:     {res['category']} (Scene: {res['sceneType']})")
            print(f"  Severity:             {res['severity']} (Score: {res['severityScore']})")
            print(f"  Confidence:           {round(res['confidence']*100)}%")
            print(f"  Objects (YOLO):       {res['objectCount']}")
            print(f"  Verification Source:  {res['verificationSource']}")
            print(f"  Reason:               {res['reason']}")
            print(f"  Processing Time:      {res['processingTime']}s")

            results_summary.append({
                "test": tc["name"],
                "verified": res["verified"],
                "wasteDetected": res["wasteDetected"],
                "category": res["category"],
                "severity": res["severity"],
                "confidence": f"{round(res['confidence']*100)}%",
                "source": res["verificationSource"],
                "time": f"{res['processingTime']}s",
                "reason": res["reason"]
            })

    print("\n" + "=" * 70)
    print("TWO-STAGE VERIFICATION PIPELINE TEST SUMMARY:")
    print("=" * 70)
    for r in results_summary:
        status_icon = "✓ ACCEPTED" if r["verified"] else "✗ REJECTED"
        print(f"[{status_icon:<10}] {r['test']:<42} | Cat={r['category']} | Sev={r['severity']} | Conf={r['confidence']}")
        print(f"             Reason: {r['reason']}")
    print("=" * 70 + "\n")

if __name__ == "__main__":
    asyncio.run(run_tests())
