export type TemperatureUnit = "C" | "F";

// Keep API data, caches and itinerary scoring in Celsius.
function degrees(celsius: number, unit: TemperatureUnit) {
  return Math.round(unit === "F" ? celsius * 1.8 + 32 : celsius);
}

export function temperature(celsius: number, unit: TemperatureUnit) {
  return `${degrees(celsius, unit)}°${unit}`;
}

export function temperatureRange(low: number, high: number, unit: TemperatureUnit) {
  return `${degrees(low, unit)}–${temperature(high, unit)}`;
}

// Saved cities store their seasonal range as a formatted Celsius string.
export function seasonTemperature(range: string, unit: TemperatureUnit) {
  const match = /^(-?\d+)–(-?\d+)°C$/.exec(range);
  return match ? temperatureRange(Number(match[1]), Number(match[2]), unit) : range;
}
