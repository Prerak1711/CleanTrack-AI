// ==========================================================================
// SHARED DRIVER LOCATION STORAGE (localStorage)
// CleanTrack AI Collection System
// ==========================================================================

const STORAGE_KEY = "cleantrack_driver_locations";

/**
 * Get all driver locations from localStorage
 * @returns {Array<{driverId: string, latitude: number, longitude: number, updatedAt: string}>}
 */
export function getDriverLocations() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
        console.error("Error reading driver locations:", e);
        return [];
    }
}

/**
 * Get a specific driver's location by driverId
 * @param {string} driverId
 * @returns {Object|null}
 */
export function getDriverLocation(driverId) {
    if (!driverId) return null;
    const locations = getDriverLocations();
    return locations.find((item) => item.driverId === driverId) || null;
}

/**
 * Save or update a driver's current GPS location in localStorage
 * @param {string} driverId
 * @param {{latitude: number, longitude: number, updatedAt?: string}} location
 */
export function saveDriverLocation(driverId, location) {
    if (!driverId || typeof location?.latitude !== "number" || typeof location?.longitude !== "number") {
        return null;
    }

    const locations = getDriverLocations();
    const updatedAt = location.updatedAt || new Date().toISOString();

    const existingIndex = locations.findIndex((item) => item.driverId === driverId);

    const updatedDriverObj = {
        driverId,
        latitude: location.latitude,
        longitude: location.longitude,
        updatedAt,
    };

    if (existingIndex !== -1) {
        locations[existingIndex] = updatedDriverObj;
    } else {
        locations.push(updatedDriverObj);
    }

    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(locations));
    } catch (e) {
        console.error("Error saving driver location:", e);
    }

    return updatedDriverObj;
}

/**
 * Remove a driver location entry
 * @param {string} driverId
 */
export function removeDriverLocation(driverId) {
    if (!driverId) return;
    const locations = getDriverLocations().filter((item) => item.driverId !== driverId);
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(locations));
    } catch (e) {
        console.error("Error removing driver location:", e);
    }
}

/**
 * Calculate dynamic status based on location freshness
 * Online: updated <= 60s
 * Stale: updated <= 300s (5 mins)
 * Offline: updated > 300s or invalid
 * @param {Object} driverObj
 * @returns {"Online" | "Stale" | "Offline"}
 */
export function getDriverStatus(driverObj) {
    if (!driverObj || !driverObj.updatedAt) {
        return "Offline";
    }

    const updatedTime = new Date(driverObj.updatedAt).getTime();
    if (isNaN(updatedTime)) {
        return "Offline";
    }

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
