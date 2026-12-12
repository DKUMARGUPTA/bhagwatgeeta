import { GitaApp } from "@/components/gita/GitaApp";
import { APP_NAME, APP_NAME_EN, SITE_URL } from "@/lib/gita/config";

export default function Page() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${SITE_URL}/#website`,
        url: SITE_URL,
        name: `${APP_NAME} · ${APP_NAME_EN}`,
        inLanguage: "hi",
        description:
          "अपने जीवन के सवालों के उत्तर श्रीमद्भगवद्गीता के श्लोकों, कथा-संदर्भ और आज के उदाहरणों के साथ।",
      },
      {
        "@type": "WebApplication",
        "@id": `${SITE_URL}/#app`,
        name: `${APP_NAME} (${APP_NAME_EN})`,
        url: SITE_URL,
        applicationCategory: "EducationalApplication",
        operatingSystem: "Web",
        inLanguage: "hi",
        description:
          "Bhagavad Gita reading and guidance app — 701 verified shlokas, Arjuna-parallel stories, modern examples and daily action steps, fully on-device.",
        offers: { "@type": "Offer", price: "0", priceCurrency: "INR" },
        featureList: [
          "701 सत्यापित श्लोक (गीता प्रेस परंपरा)",
          "हिंदी + अंग्रेज़ी अर्थ व शब्दार्थ",
          "कथा-संदर्भ और आज के उदाहरण",
          "श्लोक सुनें — रिकॉर्डेड पाठ और डिवाइस आवाज़",
          "बुकमार्क और निजी डायरी — पूरी तरह डिवाइस पर",
        ],
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <link rel="preload" as="image" href="/comics/hero.webp" fetchPriority="high" />
      <GitaApp />
    </>
  );
}
