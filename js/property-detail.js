import { trackEvent } from "./tracking.js";

const message = document.querySelector("#property-message");
const content = document.querySelector("#property-content");
const propertyId = new URLSearchParams(window.location.search).get("id");

function showMessage(text, isError = false) {
  message.textContent = text;
  message.classList.toggle("property-message--error", isError);
  message.hidden = false;
}

function renderProperty(property) {
  document.title = `${property.name} | Epsilon Clubs`;
  document.querySelector('meta[name="description"]').content = property.description;
  const canonicalUrl = `https://epsilonclubs.com/property.html?id=${encodeURIComponent(property.id)}`;
  document.querySelector("#property-canonical")?.setAttribute("href", canonicalUrl);
  document.querySelector('meta[property="og:url"]')?.setAttribute("content", canonicalUrl);
  document.querySelector('meta[property="og:title"]')?.setAttribute("content", `${property.name} | Epsilon Clubs`);
  document.querySelector('meta[property="og:description"]')?.setAttribute("content", property.description);
  document.querySelector('meta[property="og:image"]')?.setAttribute("content", `https://epsilonclubs.com/${property.image}`);
  document.querySelector("#property-image").src = property.image;
  document.querySelector("#property-image").alt = `Property view for ${property.name}`;
  document.querySelector("#property-category").textContent = property.category;
  document.querySelector("#property-name").textContent = property.name;
  document.querySelector("#property-location").textContent = property.location;
  document.querySelector("#property-description").textContent = property.description;

  const whatsappMessage = encodeURIComponent(`Hello Epsilon Clubs, I would like to know more about ${property.name}.`);
  document.querySelector("#property-whatsapp").href = `https://wa.me/919867561744?text=${whatsappMessage}`;

  document.querySelectorAll("[data-facility]").forEach((item) => {
    const facility = item.dataset.facility;
    const isListed = property.features.includes(facility);
    const status = item.querySelector("[data-facility-status]");
    status.textContent = isListed ? "Listed in the published description" : "Not specified in the published description";
    item.classList.toggle("amenity-item--listed", isListed);
  });

  const highlights = document.querySelector("#property-highlights");
  const featureList = document.querySelector("#property-feature-list");
  if (property.features.length > 0) {
    featureList.replaceChildren(...property.features.map((feature) => {
      const item = document.createElement("li");
      item.textContent = feature;
      return item;
    }));
    highlights.hidden = false;
  }

  trackEvent("view_property", { content_name: property.name, content_category: property.category, content_ids: [property.id] });
  message.hidden = true;
  content.hidden = false;
}

async function loadProperty() {
  if (!propertyId) {
    showMessage("Choose a property from the destination directory to view its details.", true);
    return;
  }

  try {
    const response = await fetch("data/properties.json");
    if (!response.ok) throw new Error(`Property list request failed with ${response.status}`);

    const properties = await response.json();
    const property = properties.find((item) => item.id === propertyId);
    if (!property) {
      showMessage("That property could not be found. Browse the full directory to choose another stay.", true);
      return;
    }

    renderProperty(property);
  } catch (error) {
    console.error("Unable to load Epsilon property details.", error);
    showMessage("Property details could not be loaded. Please refresh or contact Epsilon Clubs.", true);
  }
}

loadProperty();
