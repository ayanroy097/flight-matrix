import type { Offer, SearchProfile } from "@/lib/types";

export function StatusCard({ profile, offers }: { profile: SearchProfile; offers: Offer[] }) {
  const economy = offers.filter((offer) => offer.cabin === "economy");
  const business = offers.filter((offer) => offer.cabin === "business");
  const verified = offers.filter((offer) => offer.verified);
  const economyLow = economy.length ? Math.min(...economy.map((offer) => offer.price)) : null;
  const businessLow = business.length ? Math.min(...business.map((offer) => offer.price)) : null;

  const format = (value: number | null) =>
    value == null
      ? "—"
      : new Intl.NumberFormat("en-IN", {
          style: "currency",
          currency: profile.currency,
          maximumFractionDigits: 0,
        }).format(value);

  return (
    <section className="metric-grid">
      <article><span>Economy low</span><strong>{format(economyLow)}</strong><small>latest successful run</small></article>
      <article><span>Business low</span><strong>{format(businessLow)}</strong><small>latest successful run</small></article>
      <article><span>Verified fares</span><strong>{verified.length}</strong><small>round-trip or open-jaw package fares</small></article>
      <article><span>Stay window</span><strong>{profile.minStayDays}–{profile.maxStayDays}d</strong><small>{profile.allowOpenJaw ? "open-jaw enabled" : "same-city return"}</small></article>
    </section>
  );
}
