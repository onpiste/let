import type { Metadata } from "next";
import Script from "next/script";
import { BRAND_CONFIG } from "@/config/brand.config";
import PricingClient from "./pricing-client";

export const metadata: Metadata = {
  title: `Pricing - ${BRAND_CONFIG.name}`,
  description:
    "Flexible pricing plans. Chrome extension with optional premium features for analytics and cloud sync.",
  keywords: [
    "OnPiste pricing",
    "browser automation pricing",
    "Chrome extension",
    "AI automation plans",
    "premium features",
    "cloud sync",
  ],
  alternates: {
    canonical: `${BRAND_CONFIG.url.base}/pricing`,
  },
  openGraph: {
    title: `Pricing - ${BRAND_CONFIG.name}`,
    description:
      "Flexible pricing plans. Chrome extension with optional premium features for analytics and cloud sync.",
    url: `${BRAND_CONFIG.url.base}/pricing`,
    type: "website",
    siteName: BRAND_CONFIG.name,
  },
  twitter: {
    card: "summary",
    title: `Pricing - ${BRAND_CONFIG.name}`,
    description: "Flexible pricing plans for AI browser automation.",
  },
};

export default function PricingPage() {
  // Structured Data - Product with Multiple Offers
  const productJsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: "OnPiste AI Browser Automation",
    description:
      "AI-powered browser automation extension with multi-agent system for Chrome and Edge browsers.",
    brand: {
      "@type": "Brand",
      name: "OnPiste",
    },
    url: `${BRAND_CONFIG.url.base}/pricing`,
    offers: [
      {
        "@type": "Offer",
        name: "Free Plan",
        price: "0",
        priceCurrency: "USD",
        availability: "https://schema.org/InStock",
        description:
          "Basic Chrome extension with AI browser automation features. 1M tokens per month.",
      },
      {
        "@type": "Offer",
        name: "Pro Plan - Monthly",
        price: "12",
        priceCurrency: "USD",
        priceValidUntil: "2026-12-31",
        availability: "https://schema.org/InStock",
        description:
          "Pro plan with advanced features, 10M tokens per month, analytics dashboard, and priority support.",
      },
      {
        "@type": "Offer",
        name: "Pro Plan - Yearly",
        price: "120",
        priceCurrency: "USD",
        priceValidUntil: "2026-12-31",
        availability: "https://schema.org/InStock",
        description:
          "Pro plan billed yearly at $10/month. Includes 10M tokens per month, analytics dashboard, and priority support.",
      },
      {
        "@type": "Offer",
        name: "Max Plan - Monthly",
        price: "30",
        priceCurrency: "USD",
        priceValidUntil: "2026-12-31",
        availability: "https://schema.org/InStock",
        description:
          "Maximum plan with unlimited features, 30M tokens per month, advanced analytics, and dedicated support.",
      },
      {
        "@type": "Offer",
        name: "Max Plan - Yearly",
        price: "300",
        priceCurrency: "USD",
        priceValidUntil: "2026-12-31",
        availability: "https://schema.org/InStock",
        description:
          "Maximum plan billed yearly at $25/month. Includes 30M tokens per month, advanced analytics, and dedicated support.",
      },
    ],
    aggregateRating: {
      "@type": "AggregateRating",
      ratingValue: "4.8",
      reviewCount: "100",
    },
  };

  // Breadcrumb Schema
  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: BRAND_CONFIG.url.base,
      },
      {
        "@type": "ListItem",
        position: 2,
        name: "Pricing",
        item: `${BRAND_CONFIG.url.base}/pricing`,
      },
    ],
  };

  return (
    <>
      <Script
        id="structured-data-product"
        type="application/ld+json"
        strategy="beforeInteractive"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd) }}
      />
      <Script
        id="structured-data-breadcrumb"
        type="application/ld+json"
        strategy="beforeInteractive"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <PricingClient />
    </>
  );
}
