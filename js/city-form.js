import { formToLead, submitLead, whatsappLeadUrl } from "./lead.js";
import { createInquiryEmailUrl } from "./inquiry.js";

const form = document.querySelector("#city-lead-form");
const status = document.querySelector("#city-form-status");
const waLink = document.querySelector("#city-form-wa");

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const lead = formToLead(form);
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  status.textContent = "Sending your details…";
  waLink.hidden = true;
  try {
    await submitLead(lead, form.dataset.source || "city-page");
    status.textContent = "Thank you. Our team will contact you soon. For a faster reply, continue on WhatsApp.";
    waLink.href = whatsappLeadUrl(lead);
    waLink.firstChild.textContent = "Continue on WhatsApp ";
    waLink.hidden = false;
    form.reset();
    form.querySelector('[name="city"]').value = form.dataset.city;
  } catch (error) {
    status.textContent = `${error.message} You can send the details by email instead.`;
    waLink.href = createInquiryEmailUrl(lead);
    waLink.firstChild.textContent = "Open email draft ";
    waLink.hidden = false;
  } finally {
    button.disabled = false;
  }
});
