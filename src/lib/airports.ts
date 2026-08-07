import type { Airport, SearchScope } from "./types";

const WC: SearchScope[] = ["western-central-europe", "europe"];
const EU: SearchScope[] = ["europe"];

export const AIRPORTS: Airport[] = [
  { code: "LHR", city: "London", country: "United Kingdom", scopes: WC },
  { code: "LGW", city: "London", country: "United Kingdom", scopes: WC },
  { code: "MAN", city: "Manchester", country: "United Kingdom", scopes: WC },
  { code: "DUB", city: "Dublin", country: "Ireland", scopes: WC },
  { code: "CDG", city: "Paris", country: "France", scopes: WC },
  { code: "ORY", city: "Paris", country: "France", scopes: WC },
  { code: "NCE", city: "Nice", country: "France", scopes: WC },
  { code: "LYS", city: "Lyon", country: "France", scopes: WC },
  { code: "AMS", city: "Amsterdam", country: "Netherlands", scopes: WC },
  { code: "BRU", city: "Brussels", country: "Belgium", scopes: WC },
  { code: "LUX", city: "Luxembourg", country: "Luxembourg", scopes: WC },
  { code: "FRA", city: "Frankfurt", country: "Germany", scopes: WC },
  { code: "MUC", city: "Munich", country: "Germany", scopes: WC },
  { code: "BER", city: "Berlin", country: "Germany", scopes: WC },
  { code: "DUS", city: "Dusseldorf", country: "Germany", scopes: WC },
  { code: "HAM", city: "Hamburg", country: "Germany", scopes: WC },
  { code: "ZRH", city: "Zurich", country: "Switzerland", scopes: WC },
  { code: "GVA", city: "Geneva", country: "Switzerland", scopes: WC },
  { code: "VIE", city: "Vienna", country: "Austria", scopes: WC },
  { code: "PRG", city: "Prague", country: "Czechia", scopes: WC },
  { code: "BUD", city: "Budapest", country: "Hungary", scopes: WC },
  { code: "WAW", city: "Warsaw", country: "Poland", scopes: WC },
  { code: "KRK", city: "Krakow", country: "Poland", scopes: WC },
  { code: "LIS", city: "Lisbon", country: "Portugal", scopes: WC },
  { code: "OPO", city: "Porto", country: "Portugal", scopes: WC },
  { code: "MAD", city: "Madrid", country: "Spain", scopes: WC },
  { code: "BCN", city: "Barcelona", country: "Spain", scopes: WC },
  { code: "AGP", city: "Malaga", country: "Spain", scopes: WC },
  { code: "MXP", city: "Milan", country: "Italy", scopes: WC },
  { code: "LIN", city: "Milan", country: "Italy", scopes: WC },
  { code: "FCO", city: "Rome", country: "Italy", scopes: WC },
  { code: "VCE", city: "Venice", country: "Italy", scopes: WC },
  { code: "NAP", city: "Naples", country: "Italy", scopes: WC },
  { code: "ZAG", city: "Zagreb", country: "Croatia", scopes: WC },
  { code: "LJU", city: "Ljubljana", country: "Slovenia", scopes: WC },
  { code: "BTS", city: "Bratislava", country: "Slovakia", scopes: WC },
  { code: "CPH", city: "Copenhagen", country: "Denmark", scopes: EU },
  { code: "OSL", city: "Oslo", country: "Norway", scopes: EU },
  { code: "ARN", city: "Stockholm", country: "Sweden", scopes: EU },
  { code: "HEL", city: "Helsinki", country: "Finland", scopes: EU },
  { code: "KEF", city: "Reykjavik", country: "Iceland", scopes: EU },
  { code: "ATH", city: "Athens", country: "Greece", scopes: EU },
  { code: "SKG", city: "Thessaloniki", country: "Greece", scopes: EU },
  { code: "SOF", city: "Sofia", country: "Bulgaria", scopes: EU },
  { code: "OTP", city: "Bucharest", country: "Romania", scopes: EU },
  { code: "BEG", city: "Belgrade", country: "Serbia", scopes: EU },
  { code: "TLL", city: "Tallinn", country: "Estonia", scopes: EU },
  { code: "RIX", city: "Riga", country: "Latvia", scopes: EU },
  { code: "VNO", city: "Vilnius", country: "Lithuania", scopes: EU },
  { code: "MLA", city: "Malta", country: "Malta", scopes: EU },
  { code: "TIA", city: "Tirana", country: "Albania", scopes: EU },
  { code: "SJJ", city: "Sarajevo", country: "Bosnia and Herzegovina", scopes: EU },
  { code: "SKP", city: "Skopje", country: "North Macedonia", scopes: EU },
  { code: "TGD", city: "Podgorica", country: "Montenegro", scopes: EU },
  { code: "LCA", city: "Larnaca", country: "Cyprus", scopes: EU }
];

const BY_CODE = new Map(AIRPORTS.map((airport) => [airport.code, airport]));

export function airportsForScope(scope: SearchScope): Airport[] {
  return AIRPORTS.filter((airport) => airport.scopes.includes(scope));
}

export function airportByCode(code: string): Airport | undefined {
  return BY_CODE.get(code.toUpperCase());
}
