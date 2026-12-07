// ==========================================================================
// DRIVER LOCATION & PRESENCE SERVICE
// CleanTrack AI Fleet Management
// ==========================================================================

import {
    updateDriverLocationApi,
    fetchActiveDriversApi,
    setDriverOfflineApi,
} from "../services/api";
import {
    updateDriverLocationInFirestore,
    fetchActiveDriversFromFirestore,
    setDriverOfflineInFirestore,
} from "../services/firestoreService";

const STORAGE_KEY = "cleantrack_driver_locations";

/**
 * Get all cached driver locations from localStorage
 * @returns {Array<{driverId: string, driverName?: string, latitude: number, longitude: number, updatedAt: string, lastSeen?: string, isOnline?: boolean}>}
 */
export function getDriverLocations() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
        console.error("Error reading driver locations from cache:", e);
        return [];
    }
}

/**
 * Save driver locations to localStorage cache
 * @param {Array} locations
 */
function setCachedDriverLocations(locations) {
    try {
        if (Array.isArray(locations)) {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(locations));
        }
    } catch (e) {
        console.error("Error writing driver locations to cache:", e);
    }
}

/**
 * Get a specific driver's location by driverId from local cache
 * @param {string} driverId
 * @returns {Object|null}
 */
export function getDriverLocation(driverId) {
    if (!driverId) return null;
    const locations = getDriverLocations();
    return locations.find((item) => item.driverId === driverId) || null;
}

/**
 * Authoritatively fetch active drivers from backend.
 * Falls back to local cache on network error to prevent false 0 active drivers.
 * @returns {Promise<Array>}
 */
export async function asyncFetchActiveDrivers() {
    try {
        const fsDrivers = await fetchActiveDriversFromFirestore();
        if (Array.isArray(fsDrivers) && fsDrivers.length > 0) {
            setCachedDriverLocations(fsDrivers);
            return fsDrivers;
        }
    } catch (fsErr) {
        console.warn("Firestore active drivers fallback:", fsErr?.message || fsErr);
    }

    try {
        const remoteDrivers = await fetchActiveDriversApi();
        if (Array.isArray(remoteDrivers)) {
            setCachedDriverLocations(remoteDrivers);
            return remoteDrivers;
        }
    } catch (error) {
        console.warn("Could not fetch active drivers from backend, using cache:", error?.message || error);
    }

    return getDriverLocations();
}

/**
 * Authoritatively update a driver's live GPS coordinates and heartbeat.
 * Sends update to backend and updates local cache.
 * @param {string} driverId
 * @param {{latitude: number, longitude: number, accuracy?: number, heading?: number, speed?: number, driverName?: string, isOnline?: boolean}} location
 * @returns {Promise<Object>}
 */
export async function asyncUpdateDriverLocation(driverId, location) {
    if (!driverId || typeof location?.latitude !== "number" || typeof location?.longitude !== "number") {
        return null;
    }

    const updatedAt = new Date().toISOString();
    const localObj = {
        driverId,
        driverName: location.driverName || "Driver",
        latitude: location.latitude,
        longitude: location.longitude,
        accuracy: location.accuracy ?? null,
        heading: location.heading ?? null,
        speed: location.speed ?? null,
        lastSeen: updatedAt,
        updatedAt,
        isOnline: location.isOnline !== false,
        status: location.isOnline !== false ? "Online" : "Offline",
    };

    // Update local cache immediately
    const locations = getDriverLocations();
    const existingIndex = locations.findIndex((item) => item.driverId === driverId);
    if (existingIndex !== -1) {
        locations[existingIndex] = { ...locations[existingIndex], ...localObj };
    } else {
        locations.push(localObj);
    }
    setCachedDriverLocations(locations);

    // Notify same-window listeners
    try {
        window.dispatchEvent(new CustomEvent("cleantrack_driver_location_updated", { detail: localObj }));
    } catch {
        // Ignore custom event failure in non-browser env
    }

    // Sync to Firestore
    try {
        await updateDriverLocationInFirestore(driverId, {
            latitude: location.latitude,
            longitude: location.longitude,
            driverName: location.driverName || "Driver",
            isOnline: location.isOnline !== false,
        });
    } catch (fsErr) {
        console.warn("Firestore driver location update deferred:", fsErr?.message || fsErr);
    }

    // Send to backend
    try {
        await updateDriverLocationApi(driverId, {
            latitude: location.latitude,
            longitude: location.longitude,
            accuracy: location.accuracy,
            heading: location.heading,
            speed: location.speed,
            driverName: location.driverName || "Driver",
            isOnline: location.isOnline !== false,
        });
    } catch (error) {
        console.warn("Backend driver location update deferred:", error?.message || error);
    }

    return localObj;
}

/**
 * Explicitly mark a driver as offline upon logout or session close.
 * @param {string} driverId
 */
export async function asyncSetDriverOffline(driverId) {
    if (!driverId) return;

    // Update local cache
    const locations = getDriverLocations().filter((item) => item.driverId !== driverId);
    setCachedDriverLocations(locations);

    try {
        window.dispatchEvent(new CustomEvent("cleantrack_driver_location_updated", { detail: { driverId, isOnline: false } }));
    } catch {
        // Ignore
    }

    try {
        await setDriverOfflineInFirestore();
    } catch (fsErr) {
        console.warn("Firestore set driver offline warning:", fsErr?.message || fsErr);
    }

    try {
        await setDriverOfflineApi(driverId);
    } catch (error) {
        console.warn("Set driver offline warning:", error?.message || error);
    }
}

/**
 * Synchronous local save (backward compatibility wrapper)
 */
export function saveDriverLocation(driverId, location) {
    return asyncUpdateDriverLocation(driverId, location);
}

/**
 * Synchronous remove (backward compatibility wrapper)
 */
export function removeDriverLocation(driverId) {
    return asyncSetDriverOffline(driverId);
}

/**
 * Calculate dynamic status based on location freshness
 * Online: updated <= 60s
 * Stale: updated <= 300s (5 mins)
 * Offline: updated > 300s or invalid or isOnline === false
 * @param {Object} driverObj
 * @returns {"Online" | "Stale" | "Offline"}
 */
export function getDriverStatus(driverObj) {
    if (!driverObj) return "Offline";
    if (driverObj.isOnline === false) return "Offline";

    const timestamp = driverObj.lastSeen || driverObj.updatedAt;
    if (!timestamp) return "Offline";

    const updatedTime = new Date(timestamp).getTime();
    if (isNaN(updatedTime)) return "Offline";

    const now = Date.now();
    const ageInSeconds = (now - updatedTime) / 1000;

    if (ageInSeconds <= 60) {
        return "Online";
    } else if (ageInSeconds <= 300) {
        return "Stale";
    } else {
        return "Offline";
    }
}
