import json
import logging
from pathlib import Path
from typing import Dict, Any, List, Optional
from shapely.geometry import shape, Point

logger = logging.getLogger("cleantrack.geolocation")

def normalize_coordinates(coords: Any) -> Any:
    """
    GeoJSON coordinates in wards_ahmedabad.geojson are stored as [latitude, longitude].
    Shapely and standard GIS expect (x, y) = [longitude, latitude].
    This function recursively converts [lat, lon] to (lon, lat).
    """
    if not coords:
        return coords
    if isinstance(coords[0], (int, float)):
        # Coordinate pair [lat, lon] -> (lon, lat)
        return (coords[1], coords[0])
    return [normalize_coordinates(c) for c in coords]


class AhmedabadWardResolver:
    """
    Service for resolving GPS coordinates (latitude, longitude) to Ahmedabad municipal wards
    using Shapely point-in-polygon spatial operations.
    """

    def __init__(self, geojson_path: Optional[Path] = None):
        if geojson_path is None:
            base_dir = Path(__file__).resolve().parent.parent
            geojson_path = base_dir / "data" / "wards_ahmedabad.geojson"

        self.geojson_path = geojson_path
        self.wards: List[Dict[str, Any]] = []
        self._load_wards()

    def _load_wards(self) -> None:
        """
        Loads and parses the GeoJSON dataset ONCE at startup.
        Normalizes coordinate order for Shapely point-in-polygon queries.
        """
        if not self.geojson_path.exists():
            logger.error(f"GeoJSON data file not found at: {self.geojson_path}")
            raise FileNotFoundError(f"GeoJSON data file not found at: {self.geojson_path}")

        logger.info(f"Loading Ahmedabad wards from: {self.geojson_path} ...")
        with open(self.geojson_path, "r", encoding="utf-8") as f:
            data = json.load(f)

        features = data.get("features", [])
        loaded_count = 0

        for feature in features:
            geometry = feature.get("geometry", {})
            properties = feature.get("properties", {})

            if not geometry or "coordinates" not in geometry:
                continue

            # Normalize [lat, lon] -> [lon, lat] for Shapely
            normalized_geometry = {
                "type": geometry.get("type"),
                "coordinates": normalize_coordinates(geometry.get("coordinates")),
            }

            polygon_shape = shape(normalized_geometry)

            ward_record = {
                "polygon": polygon_shape,
                "sourcewardcode": str(properties.get("sourcewardcode", "")),
                "sourcewardname": str(properties.get("sourcewardname", "")),
                "ward_lgd_code": (
                    str(properties.get("ward_lgd_code"))
                    if properties.get("ward_lgd_code") is not None
                    else ""
                ),
                "ward_lgd_name": str(properties.get("ward_lgd_name", "")),
                "properties": properties,
            }
            self.wards.append(ward_record)
            loaded_count += 1

        logger.info(f"Successfully loaded and normalized {loaded_count} Ahmedabad wards.")

    def resolve_location(self, latitude: float, longitude: float) -> Dict[str, Any]:
        """
        Resolves a GPS coordinate to an Ahmedabad municipal ward.

        Validation:
        - latitude between -90 and 90
        - longitude between -180 and 180

        Returns:
            Dict containing success status, ward details or error message.
        """
        if not (-90.0 <= latitude <= 90.0):
            raise ValueError("Latitude must be between -90 and 90 degrees.")

        if not (-180.0 <= longitude <= 180.0):
            raise ValueError("Longitude must be between -180 and 180 degrees.")

        # Construct Shapely Point with (x, y) = (longitude, latitude)
        point = Point(longitude, latitude)

        matching_wards = []
        for ward in self.wards:
            # Use polygon.covers(point) to handle boundary points robustly
            if ward["polygon"].covers(point):
                matching_wards.append(ward)

        if not matching_wards:
            return {
                "success": False,
                "error": "Location is outside supported Ahmedabad ward boundaries.",
            }

        if len(matching_wards) > 1:
            ward_codes = [w["sourcewardcode"] for w in matching_wards]
            logger.warning(
                f"Coordinate ({latitude}, {longitude}) covers multiple ward boundaries: {ward_codes}. "
                f"Selecting deterministically."
            )
            # Sort deterministically by sourcewardcode
            matching_wards.sort(key=lambda w: (w["sourcewardcode"], w["sourcewardname"]))

        selected_ward = matching_wards[0]

        return {
            "success": True,
            "city": "Ahmedabad",
            "ward_code": selected_ward["sourcewardcode"],
            "ward_name": selected_ward["sourcewardname"],
            "ward_lgd_code": selected_ward["ward_lgd_code"],
            "latitude": latitude,
            "longitude": longitude,
        }


# Singleton service instance
geolocation_service = AhmedabadWardResolver()
