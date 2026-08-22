import axios from "axios";
import { auth } from "./firebase";

// =========================================================
// API CONFIGURATION
// =========================================================

const API_BASE_URL =
    import.meta.env.VITE_API_URL ||
    "https://cleantrack-ai-backend.onrender.com";


// =========================================================
// AXIOS CLIENT
// =========================================================

const apiClient = axios.create({
    baseURL: API_BASE_URL,
    timeout: 60000,
    headers: {
        Accept: "application/json",
    },
});

// Attach Firebase ID token to all outbound API requests
apiClient.interceptors.request.use(async (config) => {
    try {
        const user = auth.currentUser;
        if (user) {
            const token = await user.getIdToken();
            config.headers.Authorization = `Bearer ${token}`;
        }
    } catch (e) {
        console.warn("Failed to attach Firebase ID token to request:", e);
    }
    return config;
});


// =========================================================
// HEALTH CHECK
// =========================================================

/**
 * Check whether the CleanTrack AI backend is online.
 *
 * Backend endpoint:
 * GET /
 *
 * @returns {Promise<Object>}
 */

export async function checkBackendHealth() {

    try {

        const response = await apiClient.get("/");

        return response.data;

    } catch (error) {

        console.warn(
            "Backend API health check failed:",
            error?.message || error
        );

        return {
            status: "offline",

            error:
                error?.message ||
                "Backend unavailable.",
        };
    }
}


// =========================================================
// BASE64 → FILE / BLOB
// =========================================================

/**
 * Convert a Base64 Data URL into a Blob.
 *
 * Example:
 *
 * data:image/jpeg;base64,/9j/4AAQ...
 *
 * @param {string} imageBase64
 * @returns {Promise<Blob>}
 */

async function base64ToBlob(imageBase64) {

    if (!imageBase64) {

        throw new Error(
            "Image data is required."
        );
    }

    try {

        const response =
            await fetch(imageBase64);

        if (!response.ok) {

            throw new Error(
                "Unable to process image data."
            );
        }

        return await response.blob();

    } catch (error) {

        throw new Error(
            "Invalid image data."
        );
    }
}


// =========================================================
// CREATE FORM DATA
// =========================================================

/**
 * Create multipart/form-data for the FastAPI backend.
 *
 * FastAPI expects:
 *
 * file: UploadFile
 *
 * @param {string} imageBase64
 * @param {string} filename
 * @returns {Promise<FormData>}
 */

async function createImageFormData(
    imageBase64,
    filename = "waste-report.jpg"
) {

    const blob =
        await base64ToBlob(
            imageBase64
        );

    const formData =
        new FormData();

    formData.append(
        "file",
        blob,
        filename
    );

    return formData;
}


// =========================================================
// VERIFY WASTE REPORT
// =========================================================

/**
 * Send a waste image to the deployed
 * CleanTrack AI model.
 *
 * Backend endpoint:
 *
 * POST /detect
 *
 * FastAPI expects:
 *
 * file: UploadFile
 *
 * @param {string} imageBase64
 * @returns {Promise<Object>}
 */

export async function verifyWasteReport(
    imageBase64
) {

    try {

        if (!imageBase64) {

            throw new Error(
                "Image data is required."
            );
        }

        // ---------------------------------------------
        // Convert Base64 → Blob → FormData
        // ---------------------------------------------

        const formData =
            await createImageFormData(
                imageBase64,
                "waste-report.jpg"
            );


        // ---------------------------------------------
        // Send image to Render backend
        // ---------------------------------------------

        const response =
            await apiClient.post(
                "/detect",
                formData,

                {
                    headers: {
                        "Content-Type":
                            "multipart/form-data",
                    },

                    timeout: 60000,
                }
            );


        // ---------------------------------------------
        // Return AI result
        // ---------------------------------------------

        return response.data;

    } catch (error) {

        console.error(
            "CleanTrack AI verification failed:",
            error?.response?.data ||
            error?.message ||
            error
        );


        // ---------------------------------------------
        // IMPORTANT:
        // Never mark failed AI verification as verified.
        // ---------------------------------------------

        return {

            status: "error",

            verified: false,

            waste_detected: false,

            category: "Unknown",

            confidence: 0,

            clean_points: 0,

            fallback: false,

            error:
                error?.response?.data?.detail ||
                error?.response?.data?.error ||
                error?.message ||
                "AI verification failed.",
        };
    }
}


// =========================================================
// ANALYZE WASTE
// =========================================================

/**
 * Analyze a waste image using the backend.
 *
 * Backend endpoint:
 *
 * POST /analyze
 *
 * FastAPI expects:
 *
 * file: UploadFile
 *
 * @param {string} imageBase64
 * @returns {Promise<Object>}
 */

export async function analyzeWaste(
    imageBase64
) {

    try {

        if (!imageBase64) {

            throw new Error(
                "Image data is required."
            );
        }


        // ---------------------------------------------
        // Convert Base64 → Blob → FormData
        // ---------------------------------------------

        const formData =
            await createImageFormData(
                imageBase64,
                "waste-analysis.jpg"
            );


        // ---------------------------------------------
        // Send image to backend
        // ---------------------------------------------

        const response =
            await apiClient.post(
                "/analyze",
                formData,

                {
                    headers: {
                        "Content-Type":
                            "multipart/form-data",
                    },

                    timeout: 60000,
                }
            );


        return response.data;

    } catch (error) {

        console.error(
            "CleanTrack AI analysis failed:",
            error?.response?.data ||
            error?.message ||
            error
        );


        throw new Error(

            error?.response?.data?.detail ||

            error?.response?.data?.error ||

            error?.message ||

            "AI analysis failed."

        );
    }
}


// =========================================================
// RENDER & SUPABASE SHARED REPORT STORAGE API
// =========================================================

/**
 * Fetch all waste reports from shared backend database.
 * Authoritative read path: GET /reports via Render FastAPI backend.
 * Render backend uses SUPABASE_SERVICE_ROLE_KEY to query Supabase PostgreSQL.
 */
export async function fetchReportsApi() {
    try {
        const response = await apiClient.get("/reports");
        if (Array.isArray(response.data)) {
            return response.data;
        }
        throw new Error("Backend GET /reports response is not a valid array.");
    } catch (error) {
        console.error("Fetch reports API failed:", error?.response?.data || error?.message || error);
        throw error;
    }
}

/**
 * Create a new waste report securely via Render FastAPI backend.
 * Render backend uploads photo to private Supabase Storage 'waste-images' bucket
 * using SUPABASE_SERVICE_ROLE_KEY and saves record to Supabase PostgreSQL.
 * Endpoint: POST /reports
 */
export async function createReportApi(reportData) {
    try {
        const response = await apiClient.post("/reports", reportData);
        return response.data;
    } catch (error) {
        console.error("Backend report creation failed:", error?.response?.data || error?.message || error);
        throw new Error(error?.response?.data?.detail || "Could not save waste report to backend.");
    }
}

/**
 * Update report status / verification securely via Render FastAPI backend.
 * Endpoint: PATCH /reports/:id
 */
export async function updateReportApi(reportId, updates) {
    try {
        const response = await apiClient.patch(`/reports/${reportId}`, updates);
        return response.data;
    } catch (error) {
        console.error("Backend report update failed:", error?.response?.data || error?.message || error);
        throw new Error(error?.response?.data?.detail || "Could not update waste report on backend.");
    }
}

/**
 * Update driver's live GPS location and heartbeat on the backend.
 * Endpoint: PUT /drivers/:driverId/location
 */
export async function updateDriverLocationApi(driverId, locationData) {
    try {
        const response = await apiClient.put(`/drivers/${encodeURIComponent(driverId)}/location`, locationData);
        return response.data;
    } catch (error) {
        console.warn("Update driver location API warning:", error?.response?.data || error?.message || error);
        throw error;
    }
}

/**
 * Fetch all active/online drivers who sent a heartbeat within the last 60 seconds.
 * Endpoint: GET /drivers/active
 */
export async function fetchActiveDriversApi() {
    try {
        const response = await apiClient.get("/drivers/active");
        if (Array.isArray(response.data)) {
            return response.data;
        }
        throw new Error("Backend GET /drivers/active response is not an array.");
    } catch (error) {
        console.warn("Fetch active drivers API warning:", error?.response?.data || error?.message || error);
        throw error;
    }
}

/**
 * Explicitly mark a driver as offline upon logout or session close.
 * Endpoint: POST /drivers/:driverId/offline
 */
export async function setDriverOfflineApi(driverId) {
    try {
        const response = await apiClient.post(`/drivers/${encodeURIComponent(driverId)}/offline`);
        return response.data;
    } catch (error) {
        console.warn("Set driver offline API warning:", error?.response?.data || error?.message || error);
        return null;
    }
}

/**
 * Fetch illegal dumping hotspots detected from historical reports.
 * Endpoint: GET /illegal-dumping-hotspots
 */
export async function fetchIllegalDumpingHotspotsApi(radiusMeters = 100, riskFilter = null) {
    try {
        const params = { radius_meters: radiusMeters };
        if (riskFilter) params.risk_filter = riskFilter;
        const response = await apiClient.get("/illegal-dumping-hotspots", { params });
        return response.data;
    } catch (error) {
        console.warn("Fetch illegal dumping hotspots API warning:", error?.response?.data || error?.message || error);
        throw error;
    }
}


// =========================================================
// DEFAULT AXIOS CLIENT
// =========================================================

export default apiClient;
