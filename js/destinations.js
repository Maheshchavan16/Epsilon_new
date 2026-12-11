const filterButtons = [...document.querySelectorAll("[data-destination-filter]")];
const searchInput = document.querySelector("#destination-search");
const resultsCount = document.querySelector("#destination-results");
const directoryStatus = document.querySelector("#directory-status");
const emptyState = document.querySelector("#destination-empty");
const grid = document.querySelector("#destination-grid");
const parameters = new URLSearchParams(window.location.search);
const searchTerm = parameters.get("q") || "";
const requestedCategory = parameters.get("category") || "all";
let properties = [];
let activeCategory = filterButtons.some((button) => button.dataset.destinationFilter === requestedCategory)
  ? requestedCategory
  : "all";

searchInput.value = searchTerm;

function categorySlug(category) {
  return category.toLocaleLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function createPropertyCard(property) {
  const card = document.createElement("article");
  card.className = "destination-card";
  card.dataset.destinationCard = "";
  card.dataset.category = categorySlug(property.category);
  card.dataset.search = [property.name, property.location, property.category, ...property.features]
    .join(" ")
    .toLocaleLowerCase();

  const imageLink = document.createElement("a");
  imageLink.className = "destination-card__image";
  imageLink.href = `property.html?id=${encodeURIComponent(property.id)}`;
  imageLink.setAttribute("aria-label", `View ${property.name} details`);

  const image = document.createElement("img");
  image.src = property.image;
  image.alt = `Property view for ${property.name}`;
  image.loading = "lazy";
  imageLink.append(image);

  const tag = document.createElement("span");
  tag.className = "destination-card__tag";
  tag.textContent = property.category;
  imageLink.append(tag);

  const arrow = document.createElement("span");
  arrow.className = "destination-card__arrow";
  arrow.setAttribute("aria-hidden", "true");
  arrow.textContent = "↗";
  imageLink.append(arrow);

  const details = document.createElement("div");
  details.className = "destination-card__details";

  const location = document.createElement("span");
  location.textContent = `${property.location}, ${property.category === "International" ? "International" : "India"}`;

  const title = document.createElement("h3");
  title.textContent = property.name;

  const detailLink = document.createElement("a");
  detailLink.className = "text-link";
  detailLink.href = imageLink.href;
  detailLink.append(document.createTextNode("View property details "));
  const linkArrow = document.createElement("span");
  linkArrow.setAttribute("aria-hidden", "true");
  linkArrow.textContent = "↗";
  detailLink.append(linkArrow);

  details.append(location, title, detailLink);
  card.append(imageLink, details);
  return card;
}

function updateDestinations() {
  const normalizedSearch = searchInput.value.trim().toLocaleLowerCase();
  const cards = [...grid.querySelectorAll("[data-destination-card]")];
  let visibleCount = 0;

  cards.forEach((card) => {
    const matchesCategory = activeCategory === "all" || card.dataset.category === activeCategory;
    const matchesSearch = !normalizedSearch || card.dataset.search.includes(normalizedSearch);
    const isVisible = matchesCategory && matchesSearch;

    card.hidden = !isVisible;
    if (isVisible) visibleCount += 1;
  });

  filterButtons.forEach((button) => {
    const isActive = button.dataset.destinationFilter === activeCategory;
    button.classList.toggle("is-active", isActive);
    button.setAttribute("aria-pressed", String(isActive));
  });

  resultsCount.textContent = `${visibleCount} ${visibleCount === 1 ? "property" : "properties"} to explore`;
  emptyState.hidden = visibleCount > 0;
}

filterButtons.forEach((button) => {
  button.addEventListener("click", () => {
    activeCategory = button.dataset.destinationFilter;
    updateDestinations();
  });
});

searchInput.addEventListener("input", updateDestinations);

async function loadProperties() {
  try {
    const response = await fetch("data/properties.json");
    if (!response.ok) throw new Error(`Property list request failed with ${response.status}`);

    const records = await response.json();
    if (!Array.isArray(records) || records.length === 0) {
      throw new Error("The property list is empty or invalid");
    }

    properties = records;
    grid.replaceChildren(...properties.map(createPropertyCard));
    directoryStatus.hidden = true;
    updateDestinations();
  } catch (error) {
    console.error("Unable to load Epsilon property listings.", error);
    directoryStatus.textContent = "The property list could not be loaded. Please refresh or contact Epsilon Clubs.";
  }
}

loadProperties();
