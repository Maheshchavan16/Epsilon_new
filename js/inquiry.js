export function createInquiryEmailUrl(values) {
  const name = values.name.trim();
  const email = values.email.trim();
  const phone = `${values.countryCode} ${values.phone.trim()}`;
  const ageGroup = values.ageGroup || "Not specified";
  const subject = encodeURIComponent(`Holiday enquiry from ${name}`);
  const body = encodeURIComponent([
    "Hello Epsilon Clubs,",
    "",
    "I would like to know more about planning a stay.",
    "",
    `Name: ${name}`,
    `City: ${values.city}`,
    `Mobile: ${phone}`,
    `Age group: ${ageGroup}`,
    `Email: ${email}`,
  ].join("\n"));

  return `mailto:hello@epsilonclubs.com?subject=${subject}&body=${body}`;
}
