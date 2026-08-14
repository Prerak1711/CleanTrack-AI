# 🌿 CleanTrack AI — Smart Waste Management & Urban Sanitation Platform

> **AI-Powered Waste Detection, Severity Assessment, Dynamic Route Optimization & Community Cleanliness Rewards System**

CleanTrack AI is an end-to-end urban cleanliness system designed for citizens, municipal authorities, and collection vehicle drivers. It leverages custom YOLO computer vision models to detect waste from camera uploads, automatically calculate severity, route drivers efficiently using OSRM road graphs, and incentivize citizens through a municipal verification points system.

---

## 🏗️ System Architecture Flow

```
[ Citizen Photo Capture ] 
          ↓
[ POST /detect (FastAPI Backend + YOLOv8) ]
          ↓
[ AI Classification & Automated Severity Assessment ]
          ↓
[ Municipal Collection Route Optimization (OSRM) ]
          ↓
[ Driver Pickup & Continuous GPS Tracking ]
          ↓
[ Municipal Authority Verification ]
          ↓
[ +10 CleanPoints Awarded & Civic Leaderboard Updated ]
```

---

## 📋 Prerequisites

Before running CleanTrack AI, ensure you have the following software installed:

- **Node.js**: `v18.0.0` or higher ([Download Node.js](https://nodejs.org/))
- **npm**: `v9.0.0` or higher (Bundled with Node.js)
- **Python**: `3.9` to `3.11` ([Download Python](https://www.python.org/))
- **Git**: Latest version ([Download Git](https://git-scm.com/))

---

## 🚀 Quick Start Guide for New Developers

Follow these step-by-step instructions to set up and run CleanTrack AI locally from scratch.

### 1. Clone the Repository

```bash
git clone https://github.com/your-username/cleantrack-ai.git
cd cleantrack-ai
```

---

### 2. Frontend Setup (React + Vite)

Install the required Node package dependencies:

```bash
npm install
```

Create a `.env` file from `.env.example`:

```bash
cp .env.example .env
```

*Default `.env` contents:*
```env
VITE_API_URL=http://localhost:8000
```

---

### 3. Backend Setup (FastAPI + YOLO AI)

Navigate to the backend directory (`cleantrack-yolo`):

```bash
cd ../cleantrack-yolo
```

Create a Python Virtual Environment:

- **Windows (PowerShell)**:
  ```powershell
  python -m venv venv
  .\venv\Scripts\Activate.ps1
  ```
- **macOS / Linux**:
  ```bash
  python3 -m venv venv
  source venv/bin/activate
  ```

Install Python Backend Dependencies:

```bash
pip install -r backend/requirements.txt
```

---

### 4. YOLO AI Model Weights Setup (`best.pt`)

The trained object detection model (`best.pt`) is **5.97 MB** and is included in the project repository under relative paths.

#### 📍 Model File Location

Ensure the trained model weight file is placed at **EXACTLY** this path:

```
cleantrack-yolo/
└── backend/
    └── models/
        └── best.pt  <-- Place 'best.pt' file here!
```

> **Note on Storage**: At **5.97 MB**, `best.pt` is lightweight and fits easily within normal Git storage limits (under 100 MB). Git LFS is optional.

---

## 🏃 Running CleanTrack AI locally

### Step A: Launch the Backend AI Service (Terminal 1)

With your virtual environment activated in `cleantrack-yolo`:

```bash
python -m uvicorn backend.main:app --reload --host 0.0.0.0 --port 8000
```

*Expected Terminal Output:*
```
Loading CleanTrack AI model from: .../backend/models/best.pt ...
✅ Model loaded successfully.
INFO:     Started server process
INFO:     Uvicorn running on http://0.0.0.0:8000
```

---

### Step B: Launch the Frontend Web Application (Terminal 2)

In `cleantrack-ai` directory:

```bash
npm run dev
```

*Expected Terminal Output:*
```
  VITE v7.3.6  ready in 420 ms

  ➜  Local:   http://localhost:5173/
```

---

### Step C: Open CleanTrack AI in Browser

Open your browser and navigate to:
```
http://localhost:5173/
```

---

## 🔑 Demo Role Credentials

CleanTrack AI features role-based access control out of the box:

| Role | Username / Email | Password | Access & Capabilities |
|---|---|---|---|
| **Citizen** | `citizen` | `citizen123` | Submit waste reports, camera/GPS, CleanPoints, Multilingual AI Chat |
| **Municipal Staff** | `municipal` | `municipal123` | Driver dashboard, route inspection, official report verification |
| **Administrator** | `admin` | `admin123` | Active driver fleet tracking, system configuration, civic rankings |

---

## 🛠️ How Frontend Communicates With Backend

1. When a citizen clicks **Report Waste** and captures a photo, the browser calls:
   `POST ${VITE_API_URL}/detect` (Default: `http://localhost:8000/detect`) with a `multipart/form-data` image payload.
2. The **FastAPI backend** passes the image array to the PyTorch/YOLO instance (`best.pt`).
3. YOLO returns bounding box coordinates, detected categories (bottles, bags, cans, etc.), and confidence scores.
4. The backend calculates severity (`Low`, `Medium`, `High`) based on object count and high-risk items (e.g. broken glass) and returns JSON data to React.
5. The citizen submits the report, which enters the **Municipal Verification Pipeline**.
6. When municipal staff clicks **Officially Verify**, **+10 CleanPoints** are awarded to the citizen and the civic leaderboard updates automatically.

---

## ❓ Troubleshooting & Common Errors

### 1. `❌ [CRITICAL ERROR] CleanTrack AI YOLO Model weights file not found`
- **Cause**: `best.pt` is missing from `backend/models/best.pt`.
- **Fix**: Copy `best.pt` into `cleantrack-yolo/backend/models/best.pt`.

### 2. `NetworkError: Failed to fetch` on Report Waste
- **Cause**: Backend API server is not running on port 8000 or CORS is blocked.
- **Fix**: Ensure Uvicorn is running (`uvicorn backend.main:app --port 8000`) and verify `VITE_API_URL` in `.env`.

### 3. PyTorch / CUDA Architecture Mismatch
- **Cause**: Incompatible PyTorch build for host GPU.
- **Fix**: Install CPU-only PyTorch for general compatibility:
  ```bash
  pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
  ```

---

## 📜 License & Acknowledgments

Built for the **Smart India Hackathon (SIH)**. Powered by React, Vite, FastAPI, PyTorch, Ultralytics YOLOv8, Leaflet, and Lucide React.
