# 🚮 CleanTrack AI

> **AI-Powered Smart Waste Reporting, Verification & Municipal Collection Management Platform**

![React](https://img.shields.io/badge/React-19.1.0-61DAFB?style=flat-square&logo=react&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-7.1.2-646CFF?style=flat-square&logo=vite&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.100.0-009688?style=flat-square&logo=fastapi&logoColor=white)
![Python](https://img.shields.io/badge/Python-3.9+-3776AB?style=flat-square&logo=python&logoColor=white)
![YOLOv8](https://img.shields.io/badge/YOLOv8-Ultralytics-00FFFF?style=flat-square)
![Firebase](https://img.shields.io/badge/Firebase-Auth-FFCA28?style=flat-square&logo=firebase&logoColor=black)
![Vercel](https://img.shields.io/badge/Vercel-Deployed-000000?style=flat-square&logo=vercel&logoColor=white)
![Render](https://img.shields.io/badge/Render-Backend-46E3B7?style=flat-square&logo=render&logoColor=black)
![Leaflet](https://img.shields.io/badge/Leaflet-1.9.4-199900?style=flat-square&logo=leaflet&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-ES6+-F7DF1E?style=flat-square&logo=javascript&logoColor=black)

---

## 📖 1. Project Overview

**CleanTrack AI** is an end-to-end, intelligent urban sanitation and waste management ecosystem developed for the **Smart India Hackathon (SIH)**. It bridges the gap between citizens, municipal authorities, and waste collection drivers by digitizing waste complaint lifecycles.

```
Citizens (Firebase Auth, Report & Track)
       ↓
AI Waste Detection (YOLOv8 & Automated Severity Engine)
       ↓
Municipal Verification (Authority Approval)
       ↓
Drivers (Live GPS Tracking & OSRM Route Optimization)
       ↓
Waste Collection & Verification
       ↓
CleanPoints Rewards & Public Cleanliness Leaderboard
```

### Key Highlights:
- **Citizen Empowerment & Secure Auth**: Citizens sign up and log in via **Firebase Authentication** (Email/Password or Google Sign-In). They capture photos of waste spots using device cameras or uploads. The browser captures real-time GPS coordinates (latitude, longitude, accuracy) to pinpoint litter locations.
- **Computer Vision Intelligence**: A custom-trained **YOLOv8 AI model** detects 18 distinct waste categories, counts objects, assesses confidence levels, and automatically calculates severity (`Low`, `Medium`, `High`) without user bias. Hosted on Render FastAPI backend.
- **Municipal Oversight & Verification**: Municipal authorities review waste reports before dispatching drivers and officially verify cleaned spots.
- **Smart Driver Dispatch & Routing**: Drivers access an interactive **Leaflet map** showing assigned pick-up locations. Real-time driver GPS tracking and **OSRM road graph shortest route optimization** streamline collection journeys.
- **Incentivized Sanitation (CleanPoints)**: Citizens earn **+10 CleanPoints** exclusively upon official municipal verification, preventing fraudulent reports while fostering civic engagement.
- **Public Cleanliness Competition**: Dynamic area rankings spotlight top-performing sectors based on verified clearance rates.
- **Multilingual AI Environmental Assistant**: A 10-language floating AI chatbot (`English`, `Hindi`, `Gujarati`, `Marathi`, `Bengali`, `Tamil`, `Telugu`, `Kannada`, `Malayalam`, `Punjabi`) answers citizen queries on recycling, waste segregation, composting, e-waste, and personal report statuses.
- **Cross-Platform Responsive Web Support**: Optimized for both desktop and mobile/Android browsers with standard geolocation support.

---

## 🛑 2. The Problem

Urban centers face critical sanitation challenges due to traditional, unorganized waste management systems:

- **Illegal Dumping & Unmanaged Garbage**: Litter hotspots accumulate rapidly without centralized tracking.
- **Delayed Municipal Response**: Lack of real-time visibility prevents municipal staff from prioritizing high-severity dumping.
- **Lack of Citizen Participation & Transparency**: Citizens feel disincentivized to report waste when complaint statuses remain opaque.
- **Inefficient Collection Routing**: Collection vehicles drive sub-optimal paths, increasing fuel consumption and operational costs.
- **Fraudulent / Duplicate Complaints**: Difficulty distinguishing valid complaints from duplicate or fake submissions.
- **Language Barriers**: Diverse urban populations struggle to access municipal guidelines due to language constraints.

---

## 💡 3. Our Solution

CleanTrack AI introduces an automated, closed-loop waste resolution workflow:

```mermaid
graph TD
    A[Citizen Firebase Login / Google Sign-In] --> B[Photo Capture + Browser GPS Location]
    B -->|POST /detect Backend| C[YOLOv8 AI Inference on Render]
    C -->|Category & Severity Analysis| D[Report Submitted to Queue]
    D --> E[Municipal Review & Verification]
    E -->|Approved| F[Driver Collection Queue]
    F -->|OSRM Road Optimization| G[Driver Pickup & Live GPS]
    G -->|Collection Complete| H[Municipal Final Verification]
    H -->|Award +10 CleanPoints| I[Citizen Points Balance Updated]
    H -->|Update Score| J[Public Civic Leaderboard]
```

---

## ✨ 4. Key Features

### 🔐 Firebase Authentication & Role-Based Access
- **Firebase Authentication Engine**: Real-time authentication supporting:
  - **Email & Password Login / Registration** (with strict minimum password security and verification).
  - **Google Sign-In** (One-click OAuth authentication for citizens).
  - **Protected Citizen Routes**: Guarded client routes ensuring only authenticated users submit reports and access user profiles.
  - **Persistent Sessions**: State preservation via Firebase Auth and client storage.
- **Four Distinct Roles**:
  - **Citizen**: Submit waste reports, view personal reports, track CleanPoints, access public leaderboard, chat with AI assistant.
  - **Municipal Staff**: Review and verify waste reports, monitor driver routes, oversee collection operations.
  - **Driver**: Access assigned pick-up spots, broadcast live location, navigate optimized routes, mark reports collected.
  - **Administrator**: System-wide fleet overview, driver registration, civic cleanliness monitoring.
- *Note on Demo Accounts*: Pre-provisioned demo accounts (`citizen@cleantrack.demo`, `municipal@cleantrack.demo`, `admin@cleantrack.demo`) are provided for hackathon evaluation and demonstration.

### 🤖 AI Waste Detection & Analysis
- **Model Architecture**: Ultralytics YOLOv8 object detection model deployed on FastAPI (`https://cleantrack-ai-backend.onrender.com`).
- **Supported Waste Classes (18 Categories)**:
  - `Aluminium-foil`, `Bottle`, `Bottle-cap`, `Broken-glass`, `Can`, `Carton`, `Cigarette`, `Cup`, `Lid`, `Other-litter`, `Other-plastic`, `Paper`, `Plastic-bag-wrapper`, `Plastic-container`, `Pop tab`, `Straw`, `Styrofoam-piece`, `Unlabeled-litter`.
- **Automated Severity Engine**:
  - Evaluates total object counts and high-risk hazard items (`Broken-glass`, `Cigarette`).
  - Assigns `High`, `Medium`, or `Low` severity automatically to prioritize municipal dispatches.

### 📸 Smart Waste Reporting & GPS Capture
- Camera capture or gallery upload.
- **Browser GPS Integration**: HTML5 Geolocation API (`navigator.geolocation.getCurrentPosition`) captures precise `latitude`, `longitude`, and `accuracy`.
- *Note*: Browser geolocation captures exact coordinates. Automatic municipal ward/locality boundary resolution is planned for a future release.
- Unique CleanTrack Report ID generation (`CT-YYYY-XXXXXX`).
- Real-time status lifecycle: `Reported` $\rightarrow$ `Collected` $\rightarrow$ `Verified` / `Rejected`.

### 📱 Responsive & Mobile-First Design
- Full responsive design optimized for Desktop, Android, and iOS mobile web browsers.
- Touch-friendly interface with camera integration and location permission prompts.

### 🗺️ Interactive Maps & Driver Navigation
- Leaflet & React-Leaflet map integration.
- Custom map markers for waste spots and collection trucks.
- Real-time driver GPS tracking (`navigator.geolocation.watchPosition`).
- **OSRM (Open Source Routing Machine)** road graph integration for shortest collection path calculation.

### 🏛️ Municipal & Admin Dashboards
- Verification queue for municipal officers.
- Fleet monitoring panel tracking active drivers, live coordinates, and pickup counts.
- Official verification toggle triggering point rewards and area score updates.

### 🏆 CleanPoints System
- **Verification-Only Reward**: **+10 CleanPoints** awarded **ONLY** when municipal staff officially verifies a report.
- **Zero Fraud Policy**: Submitting a report, AI detection, driver assignment, or driver collection awards **0 points**. Rejected reports receive **0 points**.
- **Anti-Duplication Protection**: `pointsAwarded` boolean flag ensures a report can **NEVER** award points twice.

### 🏆 Public Cleanliness Competition
- Public citizen leaderboard ranking residents by CleanPoints and verified reports.
- Sector cleanliness scoring reflecting verified clearance rates.

### 🌐 Multilingual AI Environmental Assistant
- Floating chat widget in bottom-right corner.
- Persisted language selection (`localStorage`) supporting 10 languages:
  - 🇬🇧 English, 🇮🇳 Hindi, 🇮🇳 Gujarati, 🇮🇳 Marathi, 🇮🇳 Bengali, 🇮🇳 Tamil, 🇮🇳 Telugu, 🇮🇳 Kannada, 🇮🇳 Malayalam, 🇮🇳 Punjabi.
- Answers questions on recycling, waste segregation (wet/dry/hazardous), home composting, e-waste safety, plastic reduction, and queries personal report statuses.

---

### 📋 Feature Implementation Status (Current vs. Planned)

| Feature | Status | Implementation Details |
|---|---|---|
| **Firebase Citizen Auth** | ✅ Implemented | Email/Password & Google OAuth Sign-In |
| **Protected Citizen Routes** | ✅ Implemented | React Router & AuthContext protection |
| **Citizen Waste Reporting** | ✅ Implemented | Photo capture & AI verification |
| **AI Waste Detection** | ✅ Implemented | YOLOv8 on Render FastAPI (`/detect`, `/analyze`) |
| **GPS Location Capture** | ✅ Implemented | HTML5 Geolocation (`latitude`, `longitude`, `accuracy`) |
| **Render FastAPI Backend** | ✅ Implemented | Live production endpoint (`https://cleantrack-ai-backend.onrender.com`) |
| **Vercel Frontend** | ✅ Implemented | Live production deployment |
| **Municipal Verification** | ✅ Implemented | Staff dashboard & report approval queue |
| **Driver Route Navigation** | ✅ Implemented | OSRM shortest-path routing & Leaflet maps |
| **CleanPoints Rewards** | ✅ Implemented | Anti-fraud verification-gated +10 points engine |
| **Multilingual AI Assistant** | ✅ Implemented | 10-language environmental guidance chatbot |
| **Municipal Ward Detection** | 🔵 Planned | GeoJSON point-in-polygon resolution |
| **Locality / Sector Mapping** | 🔵 Planned | Automatic area mapping from coordinates |
| **Ahmedabad Ward Integration** | 🔵 Planned | Ahmedabad municipal ward polygon dataset |
| **Gandhinagar Ward Integration**| 🔵 Planned | Gandhinagar sector & ward boundary mapping |
| **Auto Driver Assignment** | 🔵 Planned | Workload & proximity-based auto dispatch |
| **Area-Based Driver Allocation**| 🔵 Planned | Administrator driver-to-ward assignment |
| **Native Android App** | 🔵 Planned | Native APK / Mobile package build |

---

## 👥 5. User Roles & Capabilities

| Role | Primary Responsibilities | Key Capabilities |
|---|---|---|
| **Citizen** | Waste Reporting & Civic Participation | Firebase Auth (Email/Google), Photo capture, GPS tagging, CleanPoints tracking, leaderboard viewing, AI Chatbot |
| **Driver** | Waste Collection & Route Execution | View assigned reports, live location streaming, OSRM shortest route navigation, mark collected |
| **Municipal Staff** | Verification & Operations Management | Inspect driver routes, verify waste reports, award CleanPoints, monitor clearance |
| **Administrator** | System Oversight & Fleet Control | Active driver fleet management, global system monitoring, civic rankings oversight |

---

## 🔄 6. Complete System Flow

1. **Authentication**: Citizen logs in via Firebase (Email/Password or Google Sign-In). Staff/Drivers use designated portals.
2. **Report Creation**: Citizen captures a photo of waste. Browser Geolocation attaches `latitude`, `longitude`, and `accuracy`.
3. **AI Inference**: Photo is sent to Render backend (`POST /detect`). YOLOv8 identifies waste categories and computes severity (`Low`, `Medium`, `High`).
4. **Queue Entry**: Report is saved to persistent storage with unique ID (`CT-2026-A8F3B9`) and initial status `pending` verification.
5. **Municipal Inspection**: Municipal staff views report queue on the Municipal Dashboard.
6. **Driver Pickup**: Driver views assigned report markers on the Leaflet map, calculates shortest route via OSRM, and marks report `collected`.
7. **Official Verification**: Municipal officer inspects collected report and clicks **Officially Verify**.
8. **Point Reward**: System verifies `pointsAwarded === false`, awards **+10 CleanPoints** to the reporting citizen, and sets `pointsAwarded = true`.
9. **Leaderboard Update**: The Citizen Community Leaderboard and sector cleanliness score update in real time.

---

## 🧪 7. AI Waste Detection (Technical Detail)

### Model Configuration
- **Framework**: Ultralytics YOLOv8
- **Model File Location**: `backend/models/best.pt` (Size: **5.97 MB**)
- **Production Server**: FastAPI hosted on Render (`https://cleantrack-ai-backend.onrender.com`)
- **Inference Mode**: PyTorch evaluation mode with confidence threshold `0.25`.

### Supported 18 Waste Categories

| Category | Type | Common Items |
|---|---|---|
| `Bottle` | Plastic / Glass | Water bottles, soda bottles |
| `Bottle-cap` | Plastic / Metal | Bottle closures |
| `Can` | Metal | Aluminum beverage cans, tin cans |
| `Carton` | Paperboard | Milk cartons, juice boxes, shipping boxes |
| `Plastic-container` | Plastic | Food containers, tubs |
| `Plastic-bag-wrapper` | Soft Plastic | Shopping bags, food wrappers |
| `Paper` | Paper | Newspapers, flyers, office paper |
| `Broken-glass` | High-Risk Hazard | Glass shards, broken bottles |
| `Cigarette` | High-Risk Hazard | Cigarette butts |
| `Aluminium-foil` | Metal | Food wrapping foil |
| `Cup` | Disposable | Coffee cups, plastic cups |
| `Lid` | Plastic / Paper | Cup lids |
| `Straw` | Plastic | Drinking straws |
| `Styrofoam-piece` | Foam | Insulation, food packaging |
| `Pop tab` | Metal | Can pull tabs |
| `Other-litter` | General Litter | Miscellaneous waste |
| `Other-plastic` | Plastic | Unclassified plastics |
| `Unlabeled-litter` | General Litter | Uncategorized debris |

---

## ⚡ 8. Automated Severity Engine

Severity is calculated deterministically inside `backend/main.py` based on detection output:

```python
HIGH_RISK_WASTE = {"Broken-glass", "Cigarette"}

# Severity Rule Logic:
if total_objects >= 6 or (total_objects >= 3 and has_high_risk):
    severity = "High"
elif total_objects >= 3 or has_high_risk:
    severity = "Medium"
else:
    severity = "Low"
```

- **High Severity**: 6+ waste objects or multiple high-risk hazard items (sharded glass, cigarettes). Dispatched with route priority.
- **Medium Severity**: 3-5 waste objects or presence of single high-risk item.
- **Low Severity**: 1-2 minor litter items.

---

## 🏆 9. CleanPoints System Logic

```
Citizen Submits Report     --> 0 CleanPoints
AI Detects Waste           --> 0 CleanPoints
Driver Pickup              --> 0 CleanPoints
Municipal Verification     --> +10 CleanPoints (Authoritative Trigger)
Report Rejection           --> 0 CleanPoints
```

### Anti-Duplication Safeguard
```javascript
// Verification Handler (reportStorage.js)
if (verificationStatus === "verified" && !report.pointsAwarded) {
    report.cleanPoints = 10;
    report.pointsAwarded = true; // Permanent flag prevents double counting
}
```

---

## 📊 10. Public Cleanliness Competition Leaderboard

*Example Community Leaderboard Representation (Calculated dynamically from verified reports):*

| Rank | Citizen | Verified Reports | Total CleanPoints |
|---|---|---|---|
| 🥇 | Aarav Sharma | 15 | 150 pts |
| 🥈 | Priya Patel | 12 | 120 pts |
| 🥉 | Rahul Verma | 9 | 90 pts |
| #4 | Neha Gupta | 7 | 70 pts |
| #5 | Prerak (Citizen) | 2 | 20 pts |

---

## 💬 11. Multilingual Environmental AI Assistant

The chatbot (`src/utils/chatAssistant.js`) combines intent classification, localized dictionaries across 10 languages, and real application data integration.

### Example User Queries:
- *"How can I reduce plastic waste?"* $\rightarrow$ Explains single-use reduction habits.
- *"What can I recycle?"* $\rightarrow$ Lists paper, cardboard, aluminum cans, glass, and PET #1 bottles.
- *"How should I segregate waste?"* $\rightarrow$ Guides green (wet), blue (dry), and red (hazardous) bins.
- *"How many points do I have?"* $\rightarrow$ Queries `reportStorage.js` and returns exact points balance (e.g. *"You currently have 20 CleanPoints from 2 verified reports"*).
- *"How do I report waste?"* $\rightarrow$ Step-by-step camera & GPS guidance.

---

## 🗺️ 12. Map and Route System

- **Map Library**: React-Leaflet (`react-leaflet`, `leaflet`).
- **Tiles**: OpenStreetMap standard tile layer (`https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png`).
- **Route Optimization Engine**: Open Source Routing Machine (OSRM) REST API (`https://router.project-osrm.org/route/v1/driving/...`).
- **Haversine Distance Sorting**: Nearest-neighbor stop ordering prioritized by report severity weight (`High`: 10x, `Medium`: 3x, `Low`: 1x).

---

## 🚀 13. System Architecture & Deployment Status

### Production Architecture
- **Frontend Host**: Vercel (React 19 + Vite SPA)
- **Backend Host**: Render (FastAPI + Uvicorn + PyTorch / YOLOv8)
- **Authentication**: Firebase Authentication
- **Source Control**: GitHub (`Prerak1711/CleanTrack-AI`)

### System Architecture Diagram

```mermaid
graph LR
    subgraph Client [Web / Mobile Browser]
        UI[React 19 SPA on Vercel]
        GPS[HTML5 Geolocation]
    end

    subgraph Auth [Firebase Services]
        FirebaseAuth[Firebase Authentication]
    end

    subgraph ProductionBackend [Render Cloud Services]
        FastAPIApp[FastAPI main.py]
        YOLOModel[YOLOv8 best.pt]
        SeverityEngine[Automated Severity Engine]
    end

    subgraph External [External APIs]
        OSRM[OSRM Route Engine]
        OSM[OpenStreetMap Tiles]
    end

    UI -->|Auth Credentials & OAuth| FirebaseAuth
    UI -->|Read Coordinates| GPS
    UI -->|POST /detect & /analyze| FastAPIApp
    FastAPIApp --> YOLOModel
    YOLOModel --> SeverityEngine
    SeverityEngine -->|JSON Detections & Severity| UI
    UI -->|Routing Queries| OSRM
    UI -->|Map Tiles| OSM
```

---

## 🛠️ 14. Tech Stack

| Component | Technology | Description |
|---|---|---|
| **Frontend Core** | React 19, Vite 7 | Fast single-page application framework |
| **Authentication** | Firebase Auth | Email/Password & Google Sign-In OAuth |
| **Frontend Hosting** | Vercel | High-availability global edge deployment |
| **Backend Hosting** | Render | Cloud container server hosting FastAPI |
| **Styling** | Vanilla CSS | Custom responsive styling & glassmorphism |
| **Icons** | Lucide React | Modern UI iconography |
| **Mapping** | Leaflet, React-Leaflet | Interactive map views & custom markers |
| **Route Optimization** | OSRM API | Road network driving route geometry |
| **Backend Framework** | Python 3.9+, FastAPI, Uvicorn | High-performance asynchronous REST API |
| **AI / ML Model** | Ultralytics YOLOv8, PyTorch | Custom computer vision object detection model |
| **Image Processing** | Pillow (PIL) | In-memory image decoding and preprocessing |
| **Client Storage** | HTML5 LocalStorage | Client-side session and report state persistence |

---

## 📁 15. Repository Project Structure

```
CleanTrack-AI/
├── backend/
│   ├── main.py                 # Primary FastAPI Backend Server (POST /detect, POST /analyze)
│   ├── app.py                  # Flask Utility Backend Server
│   ├── requirements.txt        # Python Dependencies List
│   └── models/
│       └── best.pt             # Trained YOLO Object Detection Model (5.97 MB)
├── server/
│   └── server.js               # Node.js Server Utility
├── src/
│   ├── components/             # Reusable UI Components (MultilingualChat, ProtectedRoute, etc.)
│   ├── context/                # React Context Providers (AuthContext.jsx)
│   ├── pages/                  # Page Views (Home, ReportWaste, MyReports, DriverDashboard, AdminDashboard, Login)
│   ├── services/               # API & Firebase Services (api.js, firebase.js)
│   └── utils/                  # Utility Engines (auth.js, reportStorage.js, pointsSystem.js, chatAssistant.js, areaUtils.js, cleanlinessScore.js)
├── public/                     # Static Web Assets
├── .env                        # Active Environment File
├── .env.example                # Environment Variable Template
├── .gitignore                  # Git Exclusion Rules
├── package.json                # Frontend Node Dependencies & Scripts
├── vercel.json                 # Vercel SPA Rewrite Rules
├── vite.config.js              # Vite Build Configuration
└── README.md                   # Project Documentation
```

---

## 📥 16. Developer Installation Guide

### Prerequisites
- **Git**
- **Node.js** (`v18+`) and **npm** (`v9+`)
- **Python** (`3.9+`) and `pip`

### Step 1: Clone Repository
```bash
git clone https://github.com/Prerak1711/CleanTrack-AI.git
cd CleanTrack-AI
```

### Step 2: Install Frontend Dependencies
```bash
npm install
```

### Step 3: Set Up Python Virtual Environment & Backend
```bash
# Navigate to backend directory
cd backend

# Create Virtual Environment
python -m venv venv

# Activate Virtual Environment
# On Windows (PowerShell):
.\venv\Scripts\Activate.ps1
# On macOS / Linux:
source venv/bin/activate

# Install Dependencies
pip install -r requirements.txt
```

### Step 4: Verify Model Weights Location
Ensure `best.pt` (5.97 MB) is present at:
```
CleanTrack-AI/backend/models/best.pt
```

---

## 🚀 17. Running the Project

### Local Development

#### 1. Start FastAPI Backend (Terminal 1)
```bash
# From CleanTrack-AI root directory
python -m uvicorn backend.main:app --reload --host 0.0.0.0 --port 8000
```
*Backend server runs at `http://localhost:8000`.*

#### 2. Start React Frontend (Terminal 2)
```bash
# From CleanTrack-AI root directory
npm run dev
```
*Frontend web app runs at `http://localhost:5173/` (or `http://localhost:5174/`).*

---

## 🔐 18. Environment Variables

Create a `.env` file in the root directory based on `.env.example`:

### Local Development Environment
```env
VITE_API_URL=http://localhost:8000
```

### Production Environment (Vercel)
```env
VITE_API_URL=https://cleantrack-ai-backend.onrender.com
```

| Variable | Description | Example Production Value |
|---|---|---|
| `VITE_API_URL` | Base URL of the FastAPI backend detection service | `https://cleantrack-ai-backend.onrender.com` |
| `VITE_FIREBASE_API_KEY` | Firebase Auth Web API Key | Configured in Vercel project settings |
| `VITE_FIREBASE_AUTH_DOMAIN` | Firebase Auth Domain | `cleantrackai-de7c2.firebaseapp.com` |
| `VITE_FIREBASE_PROJECT_ID` | Firebase Project ID | `cleantrackai-de7c2` |
| `VITE_FIREBASE_STORAGE_BUCKET` | Firebase Storage Bucket | `cleantrackai-de7c2.firebasestorage.app` |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Firebase Sender ID | Configured in Vercel project settings |
| `VITE_FIREBASE_APP_ID` | Firebase App ID | Configured in Vercel project settings |

> **Note**: Vite environment variables are bundled during compilation. If you update production environment variables in Vercel, trigger a redeployment for changes to take effect.

---

## 📡 19. API Reference

### 1. Health Check
- **Endpoint**: `GET /`
- **Description**: Returns API status and model load confirmation.
- **Response Example**:
  ```json
  {
    "service": "CleanTrack AI",
    "status": "online",
    "version": "1.0.0"
  }
  ```

### 2. Detect Waste
- **Endpoint**: `POST /detect`
- **Content-Type**: `multipart/form-data`
- **Request Body**:
  - `file`: UploadFile (`JPEG` / `PNG`)
- **Description**: Performs YOLOv8 object detection on the uploaded image and evaluates waste severity.

### 3. Analyze Waste
- **Endpoint**: `POST /analyze`
- **Content-Type**: `multipart/form-data`
- **Request Body**:
  - `file`: UploadFile (`JPEG` / `PNG`)
- **Description**: Evaluates image content for detailed category classification, hazard assessment, confidence scores, and severity details.

---

## 📄 20. Detection Response JSON Example

```json
{
  "success": true,
  "wasteDetected": true,
  "verificationStatus": "review",
  "category": "Bottle",
  "confidence": 0.89,
  "objectCount": 4,
  "wasteTypes": ["Bottle", "Plastic-container"],
  "severity": "Medium",
  "severityScore": 4,
  "severityReason": "Moderate waste volume detected (4 items).",
  "imageWidth": 640,
  "imageHeight": 480,
  "detections": [
    {
      "class": "Bottle",
      "confidence": 0.89,
      "box": [120.5, 80.2, 340.0, 410.1]
    },
    {
      "class": "Plastic-container",
      "confidence": 0.82,
      "box": [400.1, 150.0, 580.4, 390.8]
    }
  ]
}
```

---

## 🔒 21. Security & Privacy

- **Firebase Authentication Safeguards**: Protected routes ensure non-authenticated users cannot create submissions or modify account data.
- **Sanitized Citizen Queries**: The AI Chatbot includes a `PRIVACY_GUARD` intent preventing unauthorized access to other users' private reports, credentials, or driver contact numbers.
- **Verification-Gated Rewards**: Points are strictly awarded via server/storage state updates during municipal verification, preventing client-side point manipulation.
- **Secret Protection**: Sensitive environment keys and backend parameters are kept out of public repositories via `.gitignore`.

---

## ⚠️ 22. Limitations

- **Browser Storage**: Prototype state is persisted via HTML5 LocalStorage.
- **Client Geolocation**: GPS accuracy depends on device hardware and browser location permissions. Current GPS functionality captures coordinates (`latitude`, `longitude`, `accuracy`) but does not automatically resolve municipal wards.
- **Cloud Backend Dependencies**: Backend AI inference availability relies on the Render production service (`https://cleantrack-ai-backend.onrender.com`).
- **Network Dependency**: AI detection requires active internet connectivity for model inference.

---

## 🔮 23. Future Enhancements & Strategic Roadmap

### 🗺️ Geographic Intelligence — Planned
Future implementation workflow:
```
GPS Coordinates (Latitude / Longitude)
       ↓
City Identification
       ↓
Municipal Ward Boundary Resolution
       ↓
Locality / Sector Identification
       ↓
Collection Area Assignment
```
- **Ahmedabad Ward Integration**: Utilizing pre-compiled GeoJSON ward datasets for point-in-polygon spatial resolution across Ahmedabad municipal zones.
- **Gandhinagar Ward Integration**: Boundary polygon mapping and sector-level resolution for Gandhinagar city.

### 📍 Multi-City Geographic Expansion
- **Phase 1 (Ahmedabad)**: Municipal ward boundary integration, ward-level GPS resolution, locality mapping.
- **Phase 2 (Gandhinagar)**: Ward boundaries, sector/locality mapping, driver area allocation.
- **Phase 3 (Statewide Expansion)**: Additional Gujarat cities with configurable municipal boundaries and city-specific driver allocation.

### 🚛 Area-Based Driver Management — Planned
Future administrative capability allowing Municipal Officers to:
- Create controlled driver accounts assigned to specific administrative boundaries.
- Assign drivers individually or by area (Ward / Locality / Sector).
- Monitor real-time driver availability status and workload metrics.
- Support automatic report re-assignment when a driver is off-duty.

### 🤖 Smart Report Assignment — Planned
Automated dispatch workflow:
```
Citizen Report Submitted
       ↓
GPS Location Captured
       ↓
City & Ward Detected
       ↓
Available Driver Search
       ↓
Distance + Workload Evaluation
       ↓
Automatic Driver Assignment
       ↓
Driver Pickup Notification
```

### 🧠 AI Model & Precision Roadmap — Planned
- **Model Accuracy**: Continuous retraining to improve precision, recall, and mAP scores across diverse lighting conditions.
- **Hazard Detection**: Enhanced identification of low-light waste, small litter items, and medical/e-waste hazards.
- **Duplicate & Anti-Fraud Protection**: AI-driven duplicate report detection and fake image classification.

### 📱 Mobile-First Roadmap — Planned
- **Native Applications**: Dedicated Android and iOS applications with background driver tracking.
- **Push Notifications**: Real-time push and SMS alerts for citizens when reports are verified or collected.
- **Offline Mode**: Offline report draft creation with automatic sync when connection is restored.

---

## 🎯 24. SIH Presentation Demo Flow

Follow this step-by-step presentation script during Hackathon judging:

1. **Citizen Portal (`/login` $\rightarrow$ Citizen)**:
   - Login via **Firebase Authentication** or use demo account (`citizen@cleantrack.demo`).
   - Click **Report Waste** $\rightarrow$ Capture/upload a waste photo.
   - Show browser **GPS Location Capture** (`latitude`, `longitude`, `accuracy`).
   - Show instant **YOLO AI Detection** output (Category, Confidence, Object Count, Automated Severity).
   - Submit report and highlight generated Report ID (`CT-2026-XXXXXX`).
   - Check CleanPoints balance $\rightarrow$ Note that points remain **0** (Pending Verification).
2. **Municipal Verification (`/login` $\rightarrow$ Municipal)**:
   - Switch role to Municipal Staff (`municipal@cleantrack.demo`).
   - Open report queue $\rightarrow$ Inspect submitted waste report.
   - Click **Officially Verify Report**.
3. **Driver Dispatch & Route (`/login` $\rightarrow$ Driver)**:
   - Switch role to Driver (`driver@cleantrack.demo`).
   - View assigned waste markers on the **Leaflet map**.
   - Inspect **OSRM Shortest Route** and mark report **Collected**.
4. **Reward & Leaderboard Verification (`/login` $\rightarrow$ Citizen)**:
   - Return to Citizen Dashboard.
   - Show updated **CleanPoints balance (+10 pts)** and Point History Log.
   - View **Public Community Leaderboard**.
   - Open **Multilingual Chatbot** $\rightarrow$ Select Hindi/Gujarati/Tamil $\rightarrow$ Ask *"How many points do I have?"* to verify real data response.

---

## 📸 25. Screenshots

### Citizen Dashboard & CleanPoints Rewards
<!-- Add screenshot here -->

### AI Waste Detection & Severity Analysis
<!-- Add screenshot here -->

### Municipal Verification & Fleet Inspection
<!-- Add screenshot here -->

### Driver Dashboard & OSRM Route Navigation
<!-- Add screenshot here -->

### Multilingual Environmental AI Assistant
<!-- Add screenshot here -->

---

## 🤝 26. Contributing

Contributions are welcome! Please follow these steps:

1. Fork the Repository.
2. Create a Feature Branch (`git checkout -b feature/SmartSanitation`).
3. Commit Changes (`git commit -m 'Add Smart Sanitation Feature'`).
4. Push to Branch (`git push origin feature/SmartSanitation`).
5. Open a Pull Request.

---

## 📜 27. License

License: To be determined.

---

## 🏆 28. SIH Project Summary

**CleanTrack AI** transforms waste management from a passive complaint system into an intelligent, verified, and incentive-driven municipal workflow. By integrating **Firebase Authentication**, **YOLOv8 computer vision**, **Render backend deployment**, **OSRM route optimization**, **verification-gated CleanPoints**, and a **10-language AI environmental assistant**, CleanTrack AI empowers citizens and municipal authorities to build cleaner, smarter, and sustainable cities together.
