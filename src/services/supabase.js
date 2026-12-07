import { createClient } from "@supabase/supabase-js";

function normalizeSupabaseUrl(value) {
    if (typeof value !== "string") return "";
    let cleaned = value.trim().replace(/^["']|["']$/g, "").trim();
    if (!cleaned) return "";

    if (/^[a-z0-9-]+\.supabase\.co(\/.*)?$/i.test(cleaned)) {
        cleaned = `https://${cleaned}`;
    }

    cleaned = cleaned.replace(/\/rest\/v1\/?$/i, "").replace(/\/+$/, "");

    try {
        const parsed = new URL(cleaned);
        if ((parsed.protocol !== "http:" && parsed.protocol !== "https:") || !parsed.hostname) {
            return "";
        }
        return cleaned;
    } catch {
        return "";
    }
}

const supabaseUrl = normalizeSupabaseUrl(import.meta.env.VITE_SUPABASE_URL || "");
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || "")
    .trim()
    .replace(/^["']|["']$/g, "")
    .trim();

function createSafeSupabaseClient(url, anonKey) {
    if (!url || !anonKey) return null;
    try {
        return createClient(url, anonKey, {
            auth: {
                persistSession: false,
                autoRefreshToken: false,
            },
        });
    } catch (err) {
        console.warn("Supabase client initialization skipped:", err?.message || err);
        return null;
    }
}

export const supabase = createSafeSupabaseClient(supabaseUrl, supabaseAnonKey);
export const isSupabaseConfigured = Boolean(supabase);

/**
 * Helper to convert Base64 Data URL to Blob
 */
export function dataURLtoBlob(dataurl) {
    if (!dataurl || typeof dataurl !== "string" || !dataurl.startsWith("data:")) {
        return null;
    }
    try {
        const arr = dataurl.split(",");
        const mimeMatch = arr[0].match(/:(.*?);/);
        const mime = mimeMatch ? mimeMatch[1] : "image/jpeg";
        const bstr = atob(arr[1]);
        let n = bstr.length;
        const u8arr = new Uint8Array(n);
        while (n--) {
            u8arr[n] = bstr.charCodeAt(n);
        }
        return new Blob([u8arr], { type: mime });
    } catch (err) {
        console.warn("dataURLtoBlob conversion error:", err);
        return null;
    }
}

/**
 * Generate 1-year signed URL for private bucket 'waste-images', falling back to public URL
 */
async function getAccessibleImageUrl(filePath) {
    if (!supabase || !filePath) return null;

    try {
        // Try creating signed URL (since bucket is private)
        const { data: signedData, error: signedError } = await supabase.storage
            .from("waste-images")
            .createSignedUrl(filePath, 60 * 60 * 24 * 365); // 1 year validity

        if (!signedError && signedData?.signedUrl) {
            return signedData.signedUrl;
        }

        // Fallback to public URL if bucket is configured public
        const { data: publicData } = supabase.storage
            .from("waste-images")
            .getPublicUrl(filePath);

        return publicData?.publicUrl || filePath;
    } catch (err) {
        console.warn("getAccessibleImageUrl error:", err);
        return filePath;
    }
}

/**
 * Upload base64 waste image to Supabase Storage bucket 'waste-images'
 */
async function uploadWasteImageToSupabase(reportId, imageBase64, imageName = "waste_photo.jpg") {
    if (!supabase || !reportId || !imageBase64) return null;

    try {
        const blob = dataURLtoBlob(imageBase64);
        if (!blob) return null;

        const safeName = (imageName || "waste_photo.jpg").replace(/[^a-zA-Z0-9._-]/g, "_");
        const filePath = `reports/${reportId}/${Date.now()}_${safeName}`;

        const { error: uploadError } = await supabase.storage
            .from("waste-images")
            .upload(filePath, blob, {
                contentType: blob.type || "image/jpeg",
                upsert: true,
            });

        if (uploadError) {
            console.warn("Supabase image upload warning:", uploadError.message);
            return null;
        }

        return await getAccessibleImageUrl(filePath);
    } catch (err) {
        console.warn("uploadWasteImageToSupabase error:", err);
        return null;
    }
}

/**
 * Standardize database row fields from snake_case or camelCase to clean CleanTrack report model
 */
export function formatSupabaseReportRow(row) {
    if (!row) return null;

    return {
        id: row.id,
        createdAt: row.created_at || row.createdAt || new Date().toISOString(),
        image: row.image_url || row.imageUrl || row.image || null,
        imageName: row.image_name || row.imageName || "waste_photo.jpg",

        location: {
            latitude: Number(row.latitude ?? row.location?.latitude ?? 0),
            longitude: Number(row.longitude ?? row.location?.longitude ?? 0),
            accuracy: row.accuracy != null ? Number(row.accuracy) : (row.location?.accuracy || null),
        },

        category: row.category || row.waste_type || "Unknown",
        confidence: Number(row.confidence ?? 0),
        objectCount: Number(row.object_count ?? row.objectCount ?? 0),
        detections: typeof row.detections === "string" ? JSON.parse(row.detections || "[]") : (row.detections || []),

        severity: row.severity || "Low",
        severityReason: row.severity_reason || row.severityReason || "AI-generated severity assessment.",
        description: row.description || "",

        userId: row.user_id || row.userId || "citizen-001",
        reporterName: row.reporter_name || row.reporterName || "Citizen User",
        verificationStatus: row.verification_status || row.verificationStatus || "pending",
        status: row.status || "reported",

        cleanPoints: Number(row.clean_points ?? row.cleanPoints ?? 0),
        pointsAwarded: Boolean(row.points_awarded ?? row.pointsAwarded ?? false),
        verifiedAt: row.verified_at || row.verifiedAt || null,
        collectedAt: row.collected_at || row.collectedAt || null,
    };
}

/**
 * Prepare Supabase insert payload supporting snake_case / camelCase fallback
 */
export function buildSupabaseInsertPayload(report) {
    const lat = Number(report.location?.latitude ?? report.latitude ?? 0);
    const lng = Number(report.location?.longitude ?? report.longitude ?? 0);
    const acc = report.location?.accuracy != null ? Number(report.location.accuracy) : (report.accuracy || null);

    return {
        id: report.id,
        created_at: report.createdAt || new Date().toISOString(),
        image_url: report.image || null,
        image_name: report.imageName || "waste_photo.jpg",
        latitude: lat,
        longitude: lng,
        accuracy: acc,
        category: report.category || "Unknown",
        confidence: Number(report.confidence || 0),
        object_count: Number(report.objectCount || report.detectionCount || 0),
        detections: JSON.stringify(report.detections || []),
        severity: report.severity || "Low",
        severity_reason: report.severityReason || "",
        description: report.description || "",
        user_id: report.userId || "citizen-001",
        reporter_name: report.reporterName || "Citizen User",
        verification_status: report.verificationStatus || "pending",
        status: report.status || "reported",
        clean_points: Number(report.cleanPoints || 0),
        points_awarded: Boolean(report.pointsAwarded || false),
    };
}

/**
 * Fetch reports directly from Supabase PostgreSQL database
 */
export async function fetchReportsFromSupabase() {
    if (!supabase) return null;

    try {
        const { data, error } = await supabase
            .from("reports")
            .select("*")
            .order("created_at", { ascending: false });

        if (error) {
            console.warn("Supabase fetch reports warning:", error.message);
            const { data: fallbackData, error: fallbackError } = await supabase
                .from("reports")
                .select("*");
            
            if (fallbackError) {
                console.error("Supabase fallback fetch error:", fallbackError.message);
                return null;
            }
            return (fallbackData || []).map(formatSupabaseReportRow);
        }

        return (data || []).map(formatSupabaseReportRow);
    } catch (err) {
        console.error("fetchReportsFromSupabase exception:", err);
        return null;
    }
}

/**
 * Save report to Supabase PostgreSQL database
 */
export async function saveReportToSupabase(report) {
    if (!supabase || !report) return null;

    try {
        // Step 1: Upload image to Supabase Storage if image is base64
        if (report.image && report.image.startsWith("data:")) {
            const uploadedUrl = await uploadWasteImageToSupabase(report.id, report.image, report.imageName);
            if (uploadedUrl) {
                report.image = uploadedUrl;
            }
        }

        // Step 2: Insert report record into Supabase PostgreSQL
        const payload = buildSupabaseInsertPayload(report);
        const { data, error } = await supabase
            .from("reports")
            .upsert([payload], { onConflict: "id" })
            .select();

        if (error) {
            console.error("Supabase insert report error:", error.message, error);
            if (error.message?.includes("column")) {
                console.warn("👉 Action Required: Run 'supabase_migration.sql' in Supabase SQL Editor to add missing database columns.");
            }
            return null;
        }

        return data && data[0] ? formatSupabaseReportRow(data[0]) : report;
    } catch (err) {
        console.error("saveReportToSupabase exception:", err);
        return null;
    }
}

/**
 * Update report status / verification in Supabase PostgreSQL
 */
export async function updateReportInSupabase(reportId, updates) {
    if (!supabase || !reportId) return null;

    try {
        const payload = {};
        if (updates.status !== undefined) payload.status = updates.status;
        if (updates.verificationStatus !== undefined) {
            payload.verification_status = updates.verificationStatus;
            payload.verificationStatus = updates.verificationStatus;
        }
        if (updates.verifiedAt !== undefined) {
            payload.verified_at = updates.verifiedAt;
            payload.verifiedAt = updates.verifiedAt;
        }
        if (updates.collectedAt !== undefined) {
            payload.collected_at = updates.collectedAt;
            payload.collectedAt = updates.collectedAt;
        }
        if (updates.cleanPoints !== undefined) {
            payload.clean_points = updates.cleanPoints;
            payload.cleanPoints = updates.cleanPoints;
        }
        if (updates.pointsAwarded !== undefined) {
            payload.points_awarded = updates.pointsAwarded;
            payload.pointsAwarded = updates.pointsAwarded;
        }

        const { data, error } = await supabase
            .from("reports")
            .update(payload)
            .eq("id", reportId)
            .select();

        if (error) {
            console.error("Supabase update report error:", error.message);
            return null;
        }

        return data && data[0] ? formatSupabaseReportRow(data[0]) : null;
    } catch (err) {
        console.error("updateReportInSupabase exception:", err);
        return null;
    }
}
