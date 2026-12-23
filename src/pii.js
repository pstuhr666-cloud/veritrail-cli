// Recognises personal data from field and variable names (English, Danish, German, French).

const RULES = [
  ["national_id", /^(cpr|cpr_?nr|cpr_?nummer|ssn|social_security(_number)?|personnummer|person_?nr|personal_?id|national_?id|steuer_?id|steuer_?identifikationsnummer|nir|numero_?secu|insee|bsn|burgerservicenummer|pesel|dni|nie|codice_?fiscale|nif|numero_?contribuinte|nino|ni_?number|national_?insurance(_number)?|ppsn?)$/i, true],
  // "patient" names the person (a patient_id, a Patient table), not their health: diagnosis, symptoms and records are.
  ["health", /(health|patient_?(record|note|history|chart|file|data|condition)|diagnos|symptom|journal|medical|medic|allerg|treatment|behandling|helbred|gesundheit|sante|blood_?(group|type)|prescription|medication)/i, true],
  // A reference to a patient is personal data; it becomes health data in a medical record (see medicalContext).
  ["patient_ref", /^patients?(_\w+)?$/i],
  ["ip_address", /^(ip|ip_?address|remote_?addr|user_?agent)$/i],
  ["email", /(^|_)(e_?mail|mail|email_address|contact_email|invoice_email)$/i],
  ["phone", /(phone|mobile|tlf|telefon|telephone|handy|portable)/i],
  ["name", /^(name|full_?name|first_?name|last_?name|given_?name|family_?name|display_?name|navn|fornavn|efternavn|vorname|nachname|nom|prenom|contact_?name|customer_?name)$/i],
  ["address", /(address|adresse|street|postcode|post_?code|zip|postal|city_and_zip|anschrift)/i],
  ["birth_date", /(birth|dob|fodsel|fødsel|geburt|naissance)/i],
  // A free-text "location" (a city, a clinic area) is not a position; coordinates are.
  ["location", /^(lat|latitude|lng|lon|longitude|geo|geo_?location|coords?|coordinates|geo_?point)$|_(lat|latitude|lng|lon|long|longitude|coords?)$/i],
  ["financial", /(iban|account_?number|kontonummer|card_?number|bank_?account|salary|loen|løn|gehalt)/i],
  ["credentials", /^(password|passwd|pwd|password_?hash)$/i],
  // Special categories (GDPR Art. 9), besides health above.
  ["religion", /^(religion|religious_?\w*|faith|belief|trosretning|konfession|religion_?id)$/i, true],
  ["ethnicity", /^(ethnicity|ethnic_?\w*|race|etnicitet|herkunft|origine_?ethnique)$/i, true],
  ["sexual_orientation", /(sexual_?orientation|sexuality|seksualitet|orientation_?sexuelle)/i, true],
  ["political_opinion", /^(political_?\w*|party_?membership|parti|politisk\w*)$/i, true],
  ["trade_union", /(trade_?union|union_?member\w*|fagforening|gewerkschaft|syndicat)/i, true],
  ["biometric", /(biometric|fingerprint|face_?(id|print|embedding|template)|iris_?scan|voice_?print)/i, true],
  ["genetic", /^(genetic\w*|dna\w*|genom\w*|genotype)$/i, true],
];

const PERSON_OBJECTS = /^(user|users|customer|customers|client|patient|patients|member|members|profile|profiles|applicant|applicants|employee|employees|lead|leads|contact|contacts|person|people|booking|bookings|candidate|candidates)$/i;

/** Classifies a field name. Returns { category, special } or null. */
export function classifyField(name) {
  // The same names come back thousands of times in a scan. Emptied when large, so a long-running server stays small.
  if (seen.size > 20_000) seen.clear();
  let r = seen.get(name); if (r === undefined) seen.set(name, r = classify(name));
  return r && { ...r };
}
const seen = new Map();
function classify(name) {
  const n = String(name).replace(/["`'\[\]]/g, "").replace(/([a-z])([A-Z])/g, "$1_$2");
  for (const [category, re, special] of RULES) if (re.test(n)) return { category, special: Boolean(special) };
  return null;
}

export const isPersonObject = (name) => PERSON_OBJECTS.test(String(name).replace(/^(req|request)\./, ""));

export const SPECIAL = new Set(["national_id", "health"]);
