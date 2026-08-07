import { OffersTable } from "@/components/offers-table";
import { SearchForm } from "@/components/search-form";
import { StatusCard } from "@/components/status-card";
import { defaultProfileInput } from "@/lib/default-profile";
import { getProfileByName, listOffers, upsertProfile } from "@/lib/repository";

export const dynamic = "force-dynamic";

export default function Home() {
  const defaultInput = defaultProfileInput();
  const profile = getProfileByName(defaultInput.name) ?? upsertProfile(defaultInput);
  const offers = listOffers(profile.id, 120);

  return (
    <main>
      <header className="hero">
        <div className="brand-mark">FM</div>
        <div className="hero-copy">
          <span className="eyebrow">FLEXIBLE FARE OPTIMIZER</span>
          <h1>Flight Matrix</h1>
          <p>
            Search the month, not a date. Compare arrival and departure gateways independently,
            then verify the cheapest open-jaw combinations against live Google Flights data.
          </p>
        </div>
        <div className="hero-meta">
          <span>ORIGIN</span><strong>{profile.origin}</strong>
          <span>SCOPE</span><strong>EUROPE</strong>
        </div>
      </header>

      <StatusCard profile={profile} offers={offers} />
      <SearchForm profile={profile} />
      <OffersTable profile={profile} offers={offers} cabin="economy" />
      <OffersTable profile={profile} offers={offers} cabin="business" />

      <footer>
        <p>Fares move. Verified means the provider returned a package fare for the selected route at scan time; it is not a booking guarantee.</p>
      </footer>
    </main>
  );
}
