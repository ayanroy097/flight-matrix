import { config } from "./config";
import { historicalLow } from "./repository";
import type { Offer } from "./types";

export async function notifyMeaningfulDrops(offers: Offer[]): Promise<void> {
  if (!config.notifyWebhookUrl) return;
  const drops = offers.flatMap((offer) => {
    const oldLow = historicalLow(offer.profileId, offer.routeKey);
    if (oldLow == null || oldLow <= 0 || offer.price >= oldLow) return [];
    const dropPercent = ((oldLow - offer.price) / oldLow) * 100;
    if (dropPercent < config.priceDropNotifyPercent) return [];
    return [{ offer, oldLow, dropPercent: Number(dropPercent.toFixed(1)) }];
  });
  if (!drops.length) return;

  const response = await fetch(config.notifyWebhookUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ type: "flight-matrix-price-drop", drops }),
  });
  if (!response.ok) {
    throw new Error(`Notification webhook failed: ${response.status}`);
  }
}
