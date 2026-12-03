export type Unit = "F" | "C";

export function toUnit(celsius: number, unit: Unit): number {
  return unit === "F" ? (celsius * 9) / 5 + 32 : celsius;
}

export function formatTemperature(
  celsius: number,
  unit: Unit,
  digits = 0,
): string {
  const value = toUnit(celsius, unit);
  return digits > 0
    ? `${value.toFixed(digits)}°`
    : `${Math.round(value)}°`;
}
