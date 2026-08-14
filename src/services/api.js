import axios from "axios";

// Local development:
// VITE_API_URL=http://localhost:8000
//
// Production:
// VITE_API_URL=https://YOUR-RENDER-BACKEND.onrender.com

const API_BASE_URL =
    import.meta.env.VITE_API_URL || "http://localhost:8000";

const apiClient = axios.create({
    baseURL: API_BASE_URL,
    headers: {
        "Content-Type": "application/json",
    },
    timeout: 60000,
});

/**
 * Health check endpoint for CleanTrack AI backend.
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
            error: error?.message || "Backend unavailable",
        };
    }
}

/**
 * Send waste image to the deployed AI model.
 *
 * Backend endpoint:
 * POST /detect
 *
 * @param {string} imageBase64
 * @returns {Promise<Object>}
 */
export async function verifyWasteReport(imageBase64) {
    try {
        if (!imageBase64) {
            throw new Error("Image data is required.");
        }

        const response = await apiClient.post("/detect", {
            image: imageBase64,
        });

        return response.data;
    } catch (error) {
        console.error(
            "CleanTrack AI verification failed:",
            error?.response?.data || error?.message || error
        );

        // Do NOT silently mark an unverified report as verified.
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
                error?.message ||
                "AI verification failed.",
        };
    }
}

/**
 * Analyze waste using the backend /analyze endpoint.
 *
 * @param {string} imageBase64
 * @returns {Promise<Object>}
 */
export async function analyzeWaste(imageBase64) {
    try {
        if (!imageBase64) {
            throw new Error("Image data is required.");
        }

        const response = await apiClient.post("/analyze", {
            image: imageBase64,
        });

        return response.data;
    } catch (error) {
        console.error(
            "CleanTrack AI analysis failed:",
            error?.response?.data || error?.message || error
        );

        throw new Error(
            error?.response?.data?.detail ||
            error?.message ||
            "AI analysis failed."
        );
    }
}

export default apiClient;