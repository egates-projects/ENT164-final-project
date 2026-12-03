export type Unit = "F" | "C";

export function toUnit(celsius: number, unit: Unit): number {
  return unit === "F" ? (celsius * 9) / 5 + 32 : celsius;
}

export function formatTemperature(celsius: number, unit: Unit): string {
  return `${Math.round(toUnit(celsius, unit))}°`;
}
