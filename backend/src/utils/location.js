export function parseGeoQuery(query) {
  const { lat, lng, radius_km } = query;
  if (lat === undefined && lng === undefined && radius_km === undefined) return null;

  const latitude = Number(lat);
  const longitude = Number(lng);
  const radius = Number(radius_km);
  if (
    String(lat ?? "").trim() === "" ||
    String(lng ?? "").trim() === "" ||
    String(radius_km ?? "").trim() === "" ||
    lat === undefined ||
    lng === undefined ||
    radius_km === undefined ||
    !Number.isFinite(latitude) ||
    latitude < -90 ||
    latitude > 90 ||
    !Number.isFinite(longitude) ||
    longitude < -180 ||
    longitude > 180 ||
    !Number.isFinite(radius) ||
    radius <= 0 ||
    radius > 500
  ) {
    throw Object.assign(new Error("lat, lng, and radius_km must be valid coordinates and a radius up to 500 km"), {
      status: 400,
    });
  }
  return { latitude, longitude, radius };
}

export function normalizeCoordinates(latitude, longitude) {
  if (latitude == null && longitude == null) return { latitude: null, longitude: null };
  const lat = Number(latitude);
  const lng = Number(longitude);
  if (
    String(latitude ?? "").trim() === "" ||
    String(longitude ?? "").trim() === "" ||
    latitude == null ||
    longitude == null ||
    !Number.isFinite(lat) ||
    lat < -90 ||
    lat > 90 ||
    !Number.isFinite(lng) ||
    lng < -180 ||
    lng > 180
  ) {
    throw Object.assign(new Error("latitude and longitude must be valid coordinate pairs"), { status: 400 });
  }
  return { latitude: lat, longitude: lng };
}

export function haversineKm(lat1, lon1, lat2, lon2) {
  if (lat1 == null || lon1 == null || lat2 == null || lon2 == null) return null;
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
}
