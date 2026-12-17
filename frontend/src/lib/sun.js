// Solar geometry for the live day/night terminator.
// Accurate to well under a degree — plenty for a globe overlay.

const RAD = Math.PI / 180

function dayOfYear(d) {
  const start = Date.UTC(d.getUTCFullYear(), 0, 0)
  return Math.floor((d.getTime() - start) / 86400000)
}

// Sub-solar point: where the sun is directly overhead right now.
export function subsolarPoint(date = new Date()) {
  const n = dayOfYear(date)
  const declination = -23.44 * Math.cos((2 * Math.PI / 365) * (n + 10))
  // Equation of time (minutes) — corrects for orbital eccentricity and tilt
  const b = (2 * Math.PI * (n - 81)) / 364
  const eot = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b)
  const utcHours = date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600
  let lon = -15 * (utcHours - 12 + eot / 60)
  lon = ((lon + 540) % 360) - 180
  return { lat: declination, lon }
}

// Latitude of the terminator line at a given longitude.
function terminatorLat(lon, sun) {
  const dec = Math.abs(sun.lat) < 0.01 ? 0.01 : sun.lat
  return Math.atan(-Math.cos((lon - sun.lon) * RAD) / Math.tan(dec * RAD)) / RAD
}

// GeoJSON for the night hemisphere (polygon) and the terminator (line).
export function nightGeoJSON(date = new Date(), step = 2) {
  const sun = subsolarPoint(date)
  const line = []
  for (let lon = -180; lon <= 180; lon += step) line.push([lon, terminatorLat(lon, sun)])
  // The dark pole is the one tilted away from the sun
  const pole = sun.lat > 0 ? -90 : 90
  const ring = [...line, [180, pole], [-180, pole], line[0]]
  return {
    sun,
    night: {
      type: 'FeatureCollection',
      features: [{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring] } }],
    },
    terminator: {
      type: 'FeatureCollection',
      features: [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: line } }],
    },
    subsolar: {
      type: 'FeatureCollection',
      features: [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [sun.lon, sun.lat] } }],
    },
  }
}

// Is a point currently in darkness? (VIIRS night passes are where flares read best.)
export function isNight(lon, lat, date = new Date()) {
  const sun = subsolarPoint(date)
  const cos = Math.sin(lat * RAD) * Math.sin(sun.lat * RAD) +
              Math.cos(lat * RAD) * Math.cos(sun.lat * RAD) * Math.cos((lon - sun.lon) * RAD)
  return cos < 0
}
