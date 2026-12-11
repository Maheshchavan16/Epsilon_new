import { GTM_ID } from "./config.js";

const STORAGE_KEY = "epsilon-attribution";
const PARAM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "fbclid", "gclid"];

window.dataLayer = window.dataLayer || [];

function readStore() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
  } catch {
    return {};
  }
}

function writeStore(value) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  } catch {
    // Storage can be blocked (private mode). Tracking then simply works per page.
  }
}

// Remembers where the visitor came from (ad campaign, source) so a lead filled in
// later, on another page, is still credited to the right Mumbai or Ahmedabad campaign.
export function captureAttribution() {
  const params = new URLSearchParams(window.location.search);
  const fresh = {};
  for (const key of PARAM_KEYS) {
    const value = params.get(key);
    if (value) fresh[key] = value.slice(0, 200);
  }
  const stored = readStore();
  if (Object.keys(fresh).length > 0) {
    writeStore({
      ...fresh,
      landing_page: window.location.pathname,
      referrer: document.referrer ? safeHost(document.referrer) : "",
      captured_at: Date.now(),
    });
    return;
  }
  if (!stored.landing_page) {
    writeStore({
      landing_page: window.location.pathname,
      referrer: document.referrer ? safeHost(document.referrer) : "direct",
      captured_at: Date.now(),
    });
  }
}

function safeHost(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
}

export function getAttribution() {
  const stored = readStore();
  return {
    utm_source: stored.utm_source || "",
    utm_medium: stored.utm_medium || "",
    utm_campaign: stored.utm_campaign || "",
    utm_content: stored.utm_content || "",
    utm_term: stored.utm_term || "",
    fbclid: stored.fbclid || "",
    gclid: stored.gclid || "",
    landing_page: stored.landing_page || "",
    referrer: stored.referrer || "",
    page: window.location.pathname + window.location.search.split("&")[0].slice(0, 80),
  };
}

export function trackEvent(name, params = {}) {
  window.dataLayer.push({ event: name, ...params });
}

function loadGtm() {
  if (!GTM_ID || document.querySelector(`script[data-gtm="${GTM_ID}"]`)) return;
  window.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
  const script = document.createElement("script");
  script.async = true;
  script.dataset.gtm = GTM_ID;
  script.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(GTM_ID)}`;
  document.head.append(script);
}

// Credits WhatsApp chats to the campaign: adds "(Ref: campaign)" to the prefilled message
// so the team can see which ad a chat came from, and fires an event for the Meta Pixel.
function handleLinkClick(event) {
  const link = event.target.closest?.("a[href]");
  if (!link) return;
  const href = link.getAttribute("href") || "";
  if (href.includes("wa.me/")) {
    const attribution = getAttribution();
    const ref = attribution.utm_campaign || attribution.utm_source;
    if (ref) {
      try {
        const url = new URL(link.href);
        const text = url.searchParams.get("text") || "Hello Epsilon Clubs, I would like to know more.";
        if (!text.includes("(Ref:")) url.searchParams.set("text", `${text} (Ref: ${ref})`);
        link.href = url.toString();
      } catch {
        // Leave the link as it is.
      }
    }
    trackEvent("whatsapp_click", { page: window.location.pathname, campaign: ref || "" });
  } else if (href.startsWith("tel:")) {
    trackEvent("phone_click", { page: window.location.pathname });
  }
}

captureAttribution();
loadGtm();
document.addEventListener("click", handleLinkClick);
