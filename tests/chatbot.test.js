import assert from "node:assert/strict";
import test from "node:test";
import { getChatAnswer } from "../js/chatbot.js";
import { createInquiryEmailUrl } from "../js/inquiry.js";

test("greets visitors", () => {
  assert.match(getChatAnswer("Hi there").text, /Hello!/);
});

test("lists the published domestic destinations", () => {
  const response = getChatAnswer("What destinations are available in India?");
  assert.match(response.text, /The Kumbhabagh Palace/);
  assert.match(response.text, /Radhika Beach Resort/);
  assert.equal(response.link.href, "contact.html#contact-details");
});

test("answers questions about a named stay without inventing live details", () => {
  const response = getChatAnswer("Can I stay at Kaani Beach Hotel?");
  assert.match(response.text, /Kaani Beach Hotel/);
  assert.match(response.text, /can’t check live availability or prices/);
});

test("provides the published contact information", () => {
  const response = getChatAnswer("How can I contact you?");
  assert.match(response.text, /hello@epsilonclubs.com/);
  assert.match(response.text, /Use the WhatsApp link below/);
  assert.doesNotMatch(response.text, /\+91 98675 61744|\+91 70692 69270/);
  assert.match(response.text, /For phone calls, use the toll-free number: 18003-096110/);
  assert.equal(response.link.href, "contact.html#contact-details");
});

test("does not invent an answer for an unsupported question", () => {
  const response = getChatAnswer("Can I bring my cat?");
  assert.match(response.text, /don’t have a verified answer/);
  assert.ok(response.link);
});

test("prepares a reviewable email draft with the inquiry details", () => {
  const url = createInquiryEmailUrl({
    name: "Sam & Alex",
    city: "Pune",
    countryCode: "+91",
    phone: "9876543210",
    ageGroup: "",
    email: "sam@example.com",
  });
  const decoded = decodeURIComponent(url);

  assert.ok(url.startsWith("mailto:hello@epsilonclubs.com?"));
  assert.match(decoded, /Sam & Alex/);
  assert.match(decoded, /Mobile: \+91 9876543210/);
  assert.match(decoded, /Age group: Not specified/);
  assert.match(decoded, /sam@example\.com/);
});
