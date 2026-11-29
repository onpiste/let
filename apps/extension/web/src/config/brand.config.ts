/**
 * Brand Configuration
 *
 * Centralized configuration for brand-related constants including:
 * - Brand name and descriptions
 * - URLs and domain
 * - Social media handles
 * - Support contacts
 *
 * Update this file to change brand information across the entire application.
 */

export const BRAND_CONFIG = {
  // Brand Identity
  name: "OnPiste",
  fullName: "OnPiste AI",
  companyName: "OnPiste LLC",

  // Descriptions
  description: {
    short: "AI-powered browser automation and web scraping platform",
    long: "OnPiste is an all-in-one AI platform for browser automation, web scraping, and intelligent data extraction. We help businesses automate repetitive tasks, extract structured data, and streamline workflows with AI-powered tools.",
    tagline: "Intelligent Browser Automation with AI",
    footer:
      "AI browser automation extension. Privacy-focused alternative to ChatGPT Atlas."
  },

  // URLs
  url: {
    production: "https://onpiste.work",
    development: "http://localhost:3000",
    base:
      process.env.NODE_ENV === "production"
        ? "https://onpiste.work"
        : "http://localhost:3000",
    chromeExtension:
      "https://chromewebstore.google.com/detail/onpiste/hmojfgaobpbggbfcaijjghjimbbjfnei",
    discord: "https://discord.gg/5YKmAJC4F"
  },

  // Social Media
  social: {
    twitter: {
      handle: "onpiste_ai",
      url: "https://x.com/use_onpiste"
    },
    linkedin: {
      company: "onpiste",
      url: "https://www.linkedin.com/company/onpiste/"
    },
    github: {
      organization: "onpiste",
      url: "https://github.com/onpiste/onpiste"
    }
  },

  // Contact
  contact: {
    support: "support@onpiste.work",
    sales: "support@onpiste.work",
    legal: "support@onpiste.work",
    privacy: "support@onpiste.work"
  },

  // Storage Keys
  storageKeys: {
    cookieConsent: "onpiste-cookie-consent",
    guestUsage: "onpiste_guest_usage_count"
  },

  // User Agent
  userAgent: "Mozilla/5.0 (compatible; OnPisteBot/1.0)",

  // Copyright
  copyright: {
    year: new Date().getFullYear(),
    text: `© ${new Date().getFullYear()} OnPiste. All rights reserved.`
  }
} as const;
