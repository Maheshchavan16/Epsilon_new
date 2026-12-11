const contactLink = {
  label: "Contact Epsilon Clubs",
  href: "contact.html#contact-details",
};

const destinationNames = [
  "The Kumbhabagh Palace — Kumbhalgarh, Rajasthan",
  "Paradise — The Whitehouse — Manali, Himachal Pradesh",
  "Bogmallo Beach Resort — South Goa",
  "Jagira Ananta Elite — Sasan Gir, Gujarat",
  "Radhika Beach Resort — Diu",
  "Radisson Blu Deira Creek — Dubai",
  "Kaani Beach Hotel — Maldives",
  "Patong Resort — Phuket, Thailand",
  "Majestic City Retreat — Dubai",
  "Ramada Colombo — Sri Lanka",
];

const indiaStays = destinationNames.slice(0, 5);
const internationalStays = destinationNames.slice(5);

function answer(text, link) {
  return link ? { text, link } : { text };
}

export function getChatAnswer(question) {
  const normalized = question.toLocaleLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
  if (!normalized) {
    return answer("Please type a question about Epsilon Clubs, a destination, or planning a stay.");
  }

  if (/^(hi|hello|hey|good morning|good afternoon|good evening)\b/.test(normalized)) {
    return answer("Hello! I can help with Epsilon destinations, experiences, and contact details. What would you like to know?");
  }

  const mentionedStay = destinationNames.find((stay) => {
    const name = stay.split(" — ")[0].toLocaleLowerCase();
    return normalized.includes(name);
  });
  if (mentionedStay) {
    return answer(
      `${mentionedStay} is listed among Epsilon Clubs' destinations. I can’t check live availability or prices here, but the team can help with current details.`,
      contactLink,
    );
  }

  if (/\b(contact|phone|call|email|address|reach|speak|talk to|team)\b/.test(normalized)) {
    return answer(
      "Use the WhatsApp link below to continue with Epsilon. For phone calls, use the toll-free number: 18003-096110. Email: hello@epsilonclubs.com.",
      contactLink,
    );
  }

  if (/\b(price|prices|cost|rate|rates|availability|booking|book|reserve|reservation|membership|offer|offers)\b/.test(normalized)) {
    return answer(
      "I don’t have live pricing, availability, membership, or booking information. Please ask the Epsilon team for current details.",
      contactLink,
    );
  }

  if (/\b(india|indian|domestic)\b/.test(normalized)) {
    return answer(`Epsilon's listed India stays are: ${indiaStays.join("; ")}. Ask the team to confirm current availability.`, contactLink);
  }

  if (/\b(international|abroad|overseas|outside india)\b/.test(normalized)) {
    return answer(`Epsilon's listed international stays are: ${internationalStays.join("; ")}. Ask the team to confirm current availability.`, contactLink);
  }

  if (/\b(destination|destinations|hotel|hotels|resort|resorts|stay|stays|where|places)\b/.test(normalized)) {
    return answer(`Epsilon lists stays in India and internationally, including ${destinationNames.slice(0, 4).join("; ")}. Browse the destination cards or ask the team for current options.`, contactLink);
  }

  if (/\b(experience|experiences|family|childhood|luxury|lavish|freedom|accommodation|activities|bonding)\b/.test(normalized)) {
    return answer(
      "Epsilon describes experiences focused on family bonding, rediscovering childhood, lavish stays, freedom to choose locations, and accommodation. Ask the team about what’s available at a specific stay.",
      contactLink,
    );
  }

  if (/\b(terms|conditions|cancellation|cancel|refund|privacy|policy)\b/.test(normalized)) {
    return answer(
      "Epsilon’s published terms and privacy policy are available in the website footer. For help interpreting a policy or questions about a booking, please contact the team.",
      contactLink,
    );
  }

  return answer(
    "I can answer common questions using Epsilon’s published website information, but I don’t have a verified answer for that yet. The Epsilon team can help with specific requests.",
    contactLink,
  );
}
