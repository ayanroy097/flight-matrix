import type { SearchScope } from "./types";

export const WESTERN_CENTRAL_EUROPE_COUNTRIES = new Set([
  "Austria", "Belgium", "Croatia", "Czechia", "Czech Republic", "France",
  "Germany", "Hungary", "Ireland", "Italy", "Luxembourg", "Netherlands",
  "Poland", "Portugal", "Slovakia", "Slovenia", "Spain", "Switzerland",
  "United Kingdom",
]);

export const EUROPE_COUNTRIES = new Set([
  ...WESTERN_CENTRAL_EUROPE_COUNTRIES,
  "Albania", "Bosnia and Herzegovina", "Bulgaria", "Cyprus", "Denmark",
  "Estonia", "Finland", "Greece", "Iceland", "Latvia", "Lithuania", "Malta",
  "Montenegro", "North Macedonia", "Norway", "Romania", "Serbia", "Sweden",
]);

export function countryMatchesScope(country: string, scope: SearchScope): boolean {
  const normalized = country.trim();
  return scope === "western-central-europe"
    ? WESTERN_CENTRAL_EUROPE_COUNTRIES.has(normalized)
    : EUROPE_COUNTRIES.has(normalized);
}
