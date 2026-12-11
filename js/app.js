import { createInquiryEmailUrl } from "./inquiry.js";
import { formToLead, submitLead, whatsappLeadUrl } from "./lead.js";

const menuToggle = document.querySelector(".menu-toggle");
const primaryNav = document.querySelector("#primary-nav");
const searchInput = document.querySelector("#destination-search");
const destinationCards = [...document.querySelectorAll(".destination-card")];
const regionButtons = [...document.querySelectorAll(".filter-button")];
const categoryButtons = [...document.querySelectorAll(".category-chip")];
const resultsCount = document.querySelector("#results-count");
const emptyState = document.querySelector("#empty-state");
const destinationDialog = document.querySelector("#destination-dialog");
const dialogImage = document.querySelector("#destination-dialog-image");
const dialogCategory = document.querySelector("#destination-dialog-category");
const dialogTitle = document.querySelector("#destination-dialog-title");
const dialogLocation = document.querySelector("#destination-dialog-location");
const dialogDescription = document.querySelector("#destination-dialog-description");
const inquiryDialog = document.querySelector("#inquiry-dialog");
const inquiryForm = document.querySelector("#inquiry-form");
const inquiryStatus = document.querySelector("#inquiry-status");
const inquiryEmailLink = document.querySelector("#inquiry-email-link");
let activeRegion = "all";
let activeCategory = "all";

function updateDestinations() {
  const searchTerm = searchInput.value.trim().toLocaleLowerCase();
  let visibleCount = 0;

  destinationCards.forEach((card) => {
    const matchesRegion = activeRegion === "all" || card.dataset.region === activeRegion;
    const matchesCategory = activeCategory === "all" || card.dataset.category === activeCategory;
    const matchesSearch = !searchTerm || card.dataset.search.includes(searchTerm);
    const isVisible = matchesRegion && matchesCategory && matchesSearch;

    card.hidden = !isVisible;
    if (isVisible) visibleCount += 1;
  });

  resultsCount.textContent = `${visibleCount} ${visibleCount === 1 ? "stay" : "stays"} to explore`;
  emptyState.hidden = visibleCount > 0;
}

function setActiveButton(buttons, selectedButton) {
  buttons.forEach((button) => {
    const isSelected = button === selectedButton;
    button.classList.toggle("is-active", isSelected);
    button.setAttribute("aria-pressed", String(isSelected));
  });
}

regionButtons.forEach((button) => {
  button.addEventListener("click", () => {
    activeRegion = button.dataset.region;
    setActiveButton(regionButtons, button);
    updateDestinations();
  });
});

categoryButtons.forEach((button) => {
  button.addEventListener("click", () => {
    activeCategory = button.dataset.category;
    setActiveButton(categoryButtons, button);
    updateDestinations();
  });
});

searchInput.addEventListener("input", updateDestinations);

document.addEventListener("keydown", (event) => {
  if (event.key === "/" && !["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) {
    event.preventDefault();
    searchInput.focus();
  }
});

menuToggle.addEventListener("click", () => {
  const isExpanded = menuToggle.getAttribute("aria-expanded") === "true";
  menuToggle.setAttribute("aria-expanded", String(!isExpanded));
  primaryNav.classList.toggle("is-open", !isExpanded);
});

primaryNav.addEventListener("click", (event) => {
  if (event.target.closest("a")) {
    menuToggle.setAttribute("aria-expanded", "false");
    primaryNav.classList.remove("is-open");
  }
});

document.querySelector("#destination-grid").addEventListener("click", (event) => {
  const destinationLink = event.target.closest("[data-open-destination]");
  if (!destinationLink) return;

  event.preventDefault();
  const card = destinationLink.closest(".destination-card");
  const image = card.querySelector("img");
  dialogImage.src = image.src;
  dialogImage.alt = image.alt;
  dialogCategory.textContent = card.dataset.categoryLabel;
  dialogTitle.textContent = card.querySelector("h3").textContent;
  dialogLocation.textContent = card.querySelector(".destination-card__details > span").textContent;
  dialogDescription.textContent = card.dataset.description;
  destinationDialog.showModal();
});

document.querySelector("[data-close-destination]").addEventListener("click", () => {
  destinationDialog.close();
});

destinationDialog.addEventListener("click", (event) => {
  if (event.target === destinationDialog) destinationDialog.close();
});

function openInquiryDialog() {
  sessionStorage.setItem("epsilon-inquiry-seen", "true");
  if (!inquiryDialog.open) inquiryDialog.show();
}

document.querySelectorAll("[data-open-inquiry]").forEach((link) => {
  link.addEventListener("click", (event) => {
    event.preventDefault();
    openInquiryDialog();
  });
});

document.querySelector("[data-close-inquiry]").addEventListener("click", () => {
  inquiryDialog.close();
});

inquiryDialog.addEventListener("click", (event) => {
  if (event.target === inquiryDialog) inquiryDialog.close();
});

inquiryForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const lead = formToLead(inquiryForm);
  const submitButton = inquiryForm.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  inquiryStatus.textContent = "Sending your details…";
  inquiryStatus.hidden = false;
  inquiryEmailLink.hidden = true;
  try {
    await submitLead(lead, "popup");
    inquiryStatus.textContent = "Thank you. Our team will contact you soon. For a faster reply, continue on WhatsApp.";
    inquiryEmailLink.href = whatsappLeadUrl(lead);
    inquiryEmailLink.target = "_blank";
    inquiryEmailLink.rel = "noreferrer";
    inquiryEmailLink.firstChild.textContent = "Continue on WhatsApp ";
    inquiryEmailLink.hidden = false;
    inquiryForm.reset();
  } catch (error) {
    // Fallback so the visitor is never stuck: the old email draft still works.
    inquiryStatus.textContent = `${error.message} You can send the details by email instead.`;
    inquiryEmailLink.href = createInquiryEmailUrl({ ...lead, ageGroup: lead.ageGroup });
    inquiryEmailLink.firstChild.textContent = "Open email draft ";
    inquiryEmailLink.hidden = false;
  } finally {
    submitButton.disabled = false;
    inquiryEmailLink.focus();
  }
});

if (sessionStorage.getItem("epsilon-inquiry-seen") !== "true") {
  window.setTimeout(() => {
    if (!destinationDialog.open) openInquiryDialog();
  }, 3000);
}

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && inquiryDialog.open) {
    event.preventDefault();
    inquiryDialog.close();
    return;
  }

  if (event.key === "Escape" && destinationDialog.open) {
    event.preventDefault();
    destinationDialog.close();
    return;
  }

});

updateDestinations();
