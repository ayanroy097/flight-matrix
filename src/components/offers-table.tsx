import type { Cabin, Offer, SearchProfile } from "@/lib/types";

function money(value: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(value);
  } catch {
    return `${currency} ${Math.round(value).toLocaleString("en-IN")}`;
  }
}

function duration(minutes: number | null): string {
  if (minutes == null) return "—";
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

export function OffersTable({
  profile,
  offers,
  cabin,
}: {
  profile: SearchProfile;
  offers: Offer[];
  cabin: Cabin;
}) {
  const rows = offers.filter((offer) => offer.cabin === cabin).slice(0, 25);
  return (
    <section className="results-section">
      <div className="results-heading">
        <div>
          <span className="eyebrow">{cabin.toUpperCase()}</span>
          <h2>{rows.length ? `${rows.length} strongest combinations` : "No results yet"}</h2>
        </div>
        <span className="cabin-chip">{cabin}</span>
      </div>

      {rows.length === 0 ? (
        <div className="empty-state">Run the matrix to populate live fares.</div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Fare</th>
                <th>Europe itinerary</th>
                <th>Dates</th>
                <th>Flights</th>
                <th>Confidence</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((offer) => (
                <tr key={`${offer.routeKey}-${offer.strategy}-${offer.id ?? "new"}`}>
                  <td className="fare-cell">
                    <strong>{money(offer.price, offer.currency)}</strong>
                    <small>{offer.stayDays} days</small>
                  </td>
                  <td>
                    <div className="route-line"><b>{profile.origin}</b><span>→</span><b>{offer.arrivalAirport}</b></div>
                    <div className="route-line muted"><b>{offer.departureAirport}</b><span>→</span><b>{profile.origin}</b></div>
                    <small>{offer.arrivalCity ?? offer.arrivalAirport} in · {offer.departureCity ?? offer.departureAirport} out</small>
                  </td>
                  <td>
                    <div>{offer.outboundDate}</div>
                    <div className="muted">{offer.returnDate}</div>
                  </td>
                  <td>
                    <div>{offer.airlines.join(", ") || "Airline unavailable"}</div>
                    <small>
                      {offer.outboundStops ?? "?"} / {offer.inboundStops ?? "?"} stops · {duration(offer.outboundDurationMinutes)} / {duration(offer.inboundDurationMinutes)}
                    </small>
                  </td>
                  <td>
                    <span className={offer.verified ? "badge verified" : "badge theoretical"}>
                      {offer.verified ? "verified fare" : "separate tickets"}
                    </span>
                    {offer.mixedCabin && <span className="badge warning">mixed cabin</span>}
                    <small className="strategy">{offer.strategy}</small>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
