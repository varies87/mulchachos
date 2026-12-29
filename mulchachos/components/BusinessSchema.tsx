import { SERVICE_CITIES } from "@/lib/content";

// Tells Google this is a real local business serving specific Dallas
// neighborhoods — the backbone of showing up in "mulch delivery near me"
// searches. Rendered once site-wide from the root layout.

export default function BusinessSchema() {
  const data = {
    "@context": "https://schema.org",
    "@type": "HomeAndConstructionBusiness",
    "@id": "https://prestonhollowmulchachos.com/#business",
    name: "Preston Hollow Mulchachos",
    description:
      "Decomposed granite, river rock, gravel, and mulch delivered and spread across Dallas and nearby cities.",
    url: "https://prestonhollowmulchachos.com",
    telephone: "214-708-7503",
    priceRange: "$$",
    image: "https://prestonhollowmulchachos.com/logo.png",
    areaServed: SERVICE_CITIES.map((name) => ({ "@type": "City", name })),
    address: {
      "@type": "PostalAddress",
      addressLocality: "Dallas",
      addressRegion: "TX",
      addressCountry: "US",
    },
    openingHoursSpecification: [
      {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
        opens: "08:00",
        closes: "18:00",
      },
    ],
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}
