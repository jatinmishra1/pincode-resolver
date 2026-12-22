const INDIA = { minLat: 6, maxLat: 38, minLon: 68, maxLon: 98 };

export function parseCoordinates(rawLat, rawLon) {
  const latitude = Number(rawLat);
  const longitude = Number(rawLon);
  // Comparisons with NaN are false, so malformed text is rejected here too.
  const inIndia =
    latitude >= INDIA.minLat &&
    latitude <= INDIA.maxLat &&
    longitude >= INDIA.minLon &&
    longitude <= INDIA.maxLon;
  return inIndia ? { latitude, longitude } : null;
}
