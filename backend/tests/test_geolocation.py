import json
from pathlib import Path
import pytest
from shapely.geometry import shape

from backend.services.geolocation import AhmedabadWardResolver, normalize_coordinates


@pytest.fixture(scope="module")
def resolver():
    """
    Fixture providing an initialized AhmedabadWardResolver instance.
    """
    return AhmedabadWardResolver()


def test_polygon_derived_ward_lookups(resolver):
    """
    Test ward lookups using coordinates derived directly from actual polygons
    in wards_ahmedabad.geojson via Shapely's representative_point().
    """
    geojson_path = Path(__file__).resolve().parent.parent / "data" / "wards_ahmedabad.geojson"
    with open(geojson_path, "r", encoding="utf-8") as f:
        data = json.load(f)

    features = data.get("features", [])
    assert len(features) >= 2, "GeoJSON must contain at least 2 features for testing."

    # Test feature 1 (e.g. Ward 12 Naroda)
    feat1 = features[0]
    props1 = feat1["properties"]
    norm_geom1 = {
        "type": feat1["geometry"]["type"],
        "coordinates": normalize_coordinates(feat1["geometry"]["coordinates"]),
    }
    poly1 = shape(norm_geom1)
    rep_point1 = poly1.representative_point()
    # rep_point is (x, y) = (lon, lat)
    lon1, lat1 = rep_point1.x, rep_point1.y

    res1 = resolver.resolve_location(latitude=lat1, longitude=lon1)
    assert res1["success"] is True
    assert res1["city"] == "Ahmedabad"
    assert res1["ward_code"] == str(props1["sourcewardcode"])
    assert res1["ward_name"] == str(props1["sourcewardname"])

    # Test feature 2 (e.g. Ward 8 Thaltej)
    feat2 = features[1]
    props2 = feat2["properties"]
    norm_geom2 = {
        "type": feat2["geometry"]["type"],
        "coordinates": normalize_coordinates(feat2["geometry"]["coordinates"]),
    }
    poly2 = shape(norm_geom2)
    rep_point2 = poly2.representative_point()
    lon2, lat2 = rep_point2.x, rep_point2.y

    res2 = resolver.resolve_location(latitude=lat2, longitude=lon2)
    assert res2["success"] is True
    assert res2["city"] == "Ahmedabad"
    assert res2["ward_code"] == str(props2["sourcewardcode"])
    assert res2["ward_name"] == str(props2["sourcewardname"])


def test_coordinate_outside_ahmedabad(resolver):
    """
    Test coordinate outside Ahmedabad boundaries (e.g. Delhi or 0,0).
    """
    # Coordinates in Delhi
    res_delhi = resolver.resolve_location(latitude=28.6139, longitude=77.2090)
    assert res_delhi["success"] is False
    assert res_delhi["error"] == "Location is outside supported Ahmedabad ward boundaries."

    # Zero coordinates
    res_zero = resolver.resolve_location(latitude=0.0, longitude=0.0)
    assert res_zero["success"] is False
    assert res_zero["error"] == "Location is outside supported Ahmedabad ward boundaries."


def test_invalid_latitude(resolver):
    """
    Test invalid latitude validation (< -90 or > 90).
    """
    with pytest.raises(ValueError, match="Latitude must be between -90 and 90"):
        resolver.resolve_location(latitude=95.0, longitude=72.57)

    with pytest.raises(ValueError, match="Latitude must be between -90 and 90"):
        resolver.resolve_location(latitude=-100.0, longitude=72.57)


def test_invalid_longitude(resolver):
    """
    Test invalid longitude validation (< -180 or > 180).
    """
    with pytest.raises(ValueError, match="Longitude must be between -180 and 180"):
        resolver.resolve_location(latitude=23.02, longitude=185.0)

    with pytest.raises(ValueError, match="Longitude must be between -180 and 180"):
        resolver.resolve_location(latitude=23.02, longitude=-190.0)


def test_boundary_point(resolver):
    """
    Test a coordinate located directly on a polygon boundary.
    """
    geojson_path = Path(__file__).resolve().parent.parent / "data" / "wards_ahmedabad.geojson"
    with open(geojson_path, "r", encoding="utf-8") as f:
        data = json.load(f)

    feat = data["features"][0]
    norm_geom = {
        "type": feat["geometry"]["type"],
        "coordinates": normalize_coordinates(feat["geometry"]["coordinates"]),
    }
    poly = shape(norm_geom)

    # Get a vertex directly on the boundary
    # Boundary ring contains (x, y) = (lon, lat)
    exterior_coords = list(poly.exterior.coords)
    boundary_lon, boundary_lat = exterior_coords[0]

    # Resolve using boundary coordinate
    res = resolver.resolve_location(latitude=boundary_lat, longitude=boundary_lon)
    assert res["success"] is True
    assert res["city"] == "Ahmedabad"
    assert "ward_code" in res
