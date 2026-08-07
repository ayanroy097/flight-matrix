export const CABINS = ["economy", "business"] as const;
export type Cabin = (typeof CABINS)[number];

export const SCOPES = ["western-central-europe", "europe"] as const;
export type SearchScope = (typeof SCOPES)[number];

export const SEARCH_BUDGETS = ["quick", "balanced", "exhaustive"] as const;
export type SearchBudget = (typeof SEARCH_BUDGETS)[number];

export type SearchProfile = {
  id: number;
  name: string;
  origin: string;
  month: string;
  scope: SearchScope;
  minStayDays: number;
  maxStayDays: number;
  currency: string;
  adults: number;
  cabins: Cabin[];
  allowOpenJaw: boolean;
  maxStops: number | null;
  maxDurationMinutes: number | null;
  budget: SearchBudget;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
};

export type SearchProfileInput = Omit<
  SearchProfile,
  "id" | "createdAt" | "updatedAt"
>;

export type Airport = {
  code: string;
  city: string;
  country: string;
  scopes: SearchScope[];
};

export type ProviderFlightSegment = {
  from: string;
  fromName?: string;
  to: string;
  toName?: string;
  departureTime?: string;
  arrivalTime?: string;
  durationMinutes?: number;
  airline?: string;
  flightNumber?: string;
  travelClass?: string;
};

export type ProviderItinerary = {
  price: number;
  currency: string;
  totalDurationMinutes: number | null;
  stops: number;
  airlines: string[];
  segments: ProviderFlightSegment[];
  departureToken?: string;
  bookingToken?: string;
  sourceUrl?: string;
  raw?: unknown;
};

export type DealCandidate = {
  destinationName: string;
  country: string;
  airportCode: string;
  startDate: string;
  endDate: string;
  price: number;
  averagePrice: number | null;
  discountPercentage: number | null;
  stops: number | null;
  airline: string | null;
  sourceUrl: string | null;
};

export type LegQuote = {
  direction: "outbound" | "inbound";
  date: string;
  airportCode: string;
  price: number;
  currency: string;
  stops: number;
  durationMinutes: number | null;
  airlines: string[];
  mixedCabin: boolean;
  providerItinerary: ProviderItinerary;
};

export type CandidatePair = {
  cabin: Cabin;
  outboundDate: string;
  returnDate: string;
  stayDays: number;
  arrivalAirport: string;
  departureAirport: string;
  theoreticalPrice: number;
  currency: string;
  outbound: LegQuote;
  inbound: LegQuote;
  openJaw: boolean;
  score: number;
};

export type OfferStrategy =
  | "verified-open-jaw"
  | "verified-roundtrip"
  | "separate-tickets"
  | "deal-seed";

export type Offer = {
  id?: number;
  profileId: number;
  runId: number;
  routeKey: string;
  cabin: Cabin;
  strategy: OfferStrategy;
  outboundDate: string;
  returnDate: string;
  stayDays: number;
  arrivalAirport: string;
  arrivalCity: string | null;
  departureAirport: string;
  departureCity: string | null;
  price: number;
  currency: string;
  airlines: string[];
  outboundStops: number | null;
  inboundStops: number | null;
  outboundDurationMinutes: number | null;
  inboundDurationMinutes: number | null;
  mixedCabin: boolean;
  verified: boolean;
  sourceUrl: string | null;
  score: number;
  raw: unknown | null;
  createdAt?: string;
};

export type SearchRun = {
  id: number;
  profileId: number;
  status: "running" | "success" | "failed";
  startedAt: string;
  finishedAt: string | null;
  providerRequests: number;
  message: string | null;
};

export type SearchProgress = {
  phase: string;
  providerRequests: number;
  candidates: number;
  verified: number;
};

export type SearchResult = {
  runId: number;
  offers: Offer[];
  providerRequests: number;
  candidateAirports: string[];
  warnings: string[];
};
