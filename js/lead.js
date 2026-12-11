import { WHATSAPP_NUMBER } from "./config.js";
import { getAttribution, trackEvent } from "./tracking.js";

export function formToLead(form) {
  const data = Object.fromEntries(new FormData(form).entries());
  return {
    name: data.name || "",
    city: data.city || "",
    countryCode: data.countryCode || "+91",
    phone: data.phone || "",
    ageGroup: data.ageGroup || "",
    email: data.email || "",
    consent: data.consent === "on" || data.consent === "true",
    website: data.website || "", // hidden honeypot
  };
}

export function whatsappLeadUrl(lead) {
  const attribution = getAttribution();
  const ref = attribution.utm_campaign || attribution.utm_source;
  const lines = [
    "Hello Epsilon Clubs, I just filled the enquiry form.",
    `Name: ${lead.name}`,
    `City: ${lead.city}`,
  ];
  if (ref) lines.push(`(Ref: ${ref})`);
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(lines.join("\n"))}`;
}

// Saves the lead on the server (database + Google Sheet + email) and tells GTM.
export async function submitLead(lead, source) {
  const response = await fetch("/api/lead", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...lead, attribution: { ...getAttribution(), page: source || window.location.pathname } }),
  });
  let data = {};
  try {
    data = await response.json();
  } catch {
    // Non-JSON reply: treated as a failure below.
  }
  if (!response.ok || !data.ok) {
    const error = new Error(data.message || "We could not save your enquiry.");
    error.status = response.status;
    throw error;
  }
  // event_id lets Meta match this browser event with a server-side (Conversions API) event later.
  trackEvent("generate_lead", { event_id: `lead-${data.id}`, lead_city: lead.city, lead_source: source || window.location.pathname });
  return data;
}
