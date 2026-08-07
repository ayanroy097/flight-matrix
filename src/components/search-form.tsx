"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { Cabin, SearchBudget, SearchProfile, SearchScope } from "@/lib/types";

type Props = { profile: SearchProfile };

export function SearchForm({ profile }: Props) {
  const router = useRouter();
  const [form, setForm] = useState(profile);
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const monthLabel = useMemo(() => {
    const [year, month] = form.month.split("-").map(Number);
    return new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" }).format(
      new Date(Date.UTC(year, month - 1, 1)),
    );
  }, [form.month]);

  function setCabin(cabin: Cabin, checked: boolean) {
    setForm((current) => ({
      ...current,
      cabins: checked
        ? [...new Set([...current.cabins, cabin])]
        : current.cabins.filter((value) => value !== cabin),
    }));
  }

  async function saveAndRun() {
    setRunning(true);
    setMessage("Saving profile…");
    try {
      const saveResponse = await fetch("/api/profiles", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          origin: form.origin,
          month: form.month,
          scope: form.scope,
          minStayDays: Number(form.minStayDays),
          maxStayDays: Number(form.maxStayDays),
          currency: form.currency,
          adults: Number(form.adults),
          cabins: form.cabins,
          allowOpenJaw: form.allowOpenJaw,
          maxStops: form.maxStops == null ? null : Number(form.maxStops),
          maxDurationMinutes:
            form.maxDurationMinutes == null ? null : Number(form.maxDurationMinutes),
          budget: form.budget,
          enabled: true,
        }),
      });
      const saved = await saveResponse.json();
      if (!saveResponse.ok) throw new Error(saved.error ?? "Could not save profile");

      setMessage("Scanning dates, gateways and return combinations…");
      const response = await fetch("/api/search", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ profileId: saved.profile.id }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Search failed");
      setMessage(
        `Done: ${result.offers.length} ranked offers, ${result.providerRequests} live API requests.`,
      );
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Search failed");
    } finally {
      setRunning(false);
    }
  }

  return (
    <section className="search-panel">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">SEARCH PROFILE</span>
          <h2>{form.origin.toUpperCase()} · {monthLabel}</h2>
        </div>
        <span className="status-dot">{running ? "SCANNING" : "READY"}</span>
      </div>

      <div className="form-grid">
        <label>
          <span>Origin</span>
          <input value={form.origin} maxLength={3} onChange={(event) => setForm({ ...form, origin: event.target.value.toUpperCase() })} />
        </label>
        <label>
          <span>Travel month</span>
          <input type="month" value={form.month} onChange={(event) => setForm({ ...form, month: event.target.value })} />
        </label>
        <label>
          <span>Minimum stay</span>
          <input type="number" min={1} value={form.minStayDays} onChange={(event) => setForm({ ...form, minStayDays: Number(event.target.value) })} />
        </label>
        <label>
          <span>Maximum stay</span>
          <input type="number" min={1} value={form.maxStayDays} onChange={(event) => setForm({ ...form, maxStayDays: Number(event.target.value) })} />
        </label>
        <label>
          <span>Region</span>
          <select value={form.scope} onChange={(event) => setForm({ ...form, scope: event.target.value as SearchScope })}>
            <option value="western-central-europe">Western + Central Europe</option>
            <option value="europe">All Europe</option>
          </select>
        </label>
        <label>
          <span>Search budget</span>
          <select value={form.budget} onChange={(event) => setForm({ ...form, budget: event.target.value as SearchBudget })}>
            <option value="quick">Quick</option>
            <option value="balanced">Balanced</option>
            <option value="exhaustive">Exhaustive</option>
          </select>
        </label>
        <label>
          <span>Max stops / leg</span>
          <select value={form.maxStops ?? ""} onChange={(event) => setForm({ ...form, maxStops: event.target.value === "" ? null : Number(event.target.value) })}>
            <option value="">Any</option>
            <option value="0">Nonstop</option>
            <option value="1">1 stop</option>
            <option value="2">2 stops</option>
          </select>
        </label>
        <label>
          <span>Currency</span>
          <input value={form.currency} maxLength={3} onChange={(event) => setForm({ ...form, currency: event.target.value.toUpperCase() })} />
        </label>
      </div>

      <div className="toggle-row">
        <label className="check"><input type="checkbox" checked={form.cabins.includes("economy")} onChange={(event) => setCabin("economy", event.target.checked)} /> Economy</label>
        <label className="check"><input type="checkbox" checked={form.cabins.includes("business")} onChange={(event) => setCabin("business", event.target.checked)} /> Business</label>
        <label className="check"><input type="checkbox" checked={form.allowOpenJaw} onChange={(event) => setForm({ ...form, allowOpenJaw: event.target.checked })} /> Open-jaw</label>
      </div>

      <div className="run-row">
        <button className="run-button" disabled={running || form.cabins.length === 0} onClick={saveAndRun}>
          {running ? "Searching live fares…" : "Run fare matrix"}
        </button>
        <p>{message ?? "Balanced mode searches every departure date in the month, then verifies the strongest combinations."}</p>
      </div>
    </section>
  );
}
