// import { CookiesProvider } from "@/app/cookies-provider";
import { TRPCProvider } from "@/components/providers/trpc-provider";
import { BRAND_CONFIG } from "@/config/brand.config";

import "@cot/extension-ui/globals.css";
import { DEFAULT_THEME, ThemeScript } from "@/lib/theme/theme-script";
import type { Metadata } from "next";
import { Onest } from "next/font/google";
import Script from "next/script";
import type { ReactNode } from "react";

import Providers from "./providers";

const onest = Onest({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "OnPiste - AI Browser Automation Extension",
  description:
    "AI web automation tool that runs in your browser. Alternative to ChatGPT Atlas with multi-agent system. Install the Chrome extension and automate your web tasks.",
  metadataBase: new URL("https://onpiste.work"),
  keywords: [
    "AI browser automation",
    "Chrome extension",
    "ChatGPT Atlas alternative",
    "web automation",
    "multi-agent system",
    "automation tool",
    "browser ai",
    "web scraping",
    "productivity tools"
  ],
  alternates: {
    canonical: "/"
  },
  openGraph: {
    siteName: "OnPiste",
    url: "https://onpiste.work"
  }
  // favicon, manifest, etc. can be configured in public directory or _document
};

export default function RootLayout({
  children
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-theme={DEFAULT_THEME}
      className={DEFAULT_THEME}
      suppressHydrationWarning
    >
      <head>
        <ThemeScript />
        <meta
          name="google-signin-client_id"
          content={process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID}
        />
      </head>
      <body className={onest.className}>
        <TRPCProvider>
          <Providers>{children}</Providers>
          {/* <CookiesProvider /> */}
        </TRPCProvider>
        {/* Microsoft Clarity Analytics - Only in production */}
        {process.env.NODE_ENV === "production" && (
          <Script id="clarity-script" strategy="afterInteractive">
            {`
              (function(c,l,a,r,i,t,y){
        c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
        t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
        y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
    })(window, document, "clarity", "script", "uaxhmtq5pw");
            `}
          </Script>
        )}

        {/* Google Analytics - Only in production */}
        {process.env.NODE_ENV === "production" && (
          <>
            <Script
              src="https://www.googletagmanager.com/gtag/js?id=G-4WYVV3KMNT"
              strategy="afterInteractive"
            />
            <Script id="google-analytics" strategy="afterInteractive">
              {`
                window.dataLayer = window.dataLayer || [];
                function gtag(){dataLayer.push(arguments);}
                gtag('js', new Date());
                gtag('config', 'G-4WYVV3KMNT');
              `}
            </Script>
          </>
        )}

        {/* Structured Data - Organization */}
        <Script
          id="structured-data-organization"
          type="application/ld+json"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "Organization",
              name: "OnPiste",
              url: "https://onpiste.work/",
              logo: "https://onpiste.work/static/Onpiste.svg",
              sameAs: [
                BRAND_CONFIG.url.discord,
                BRAND_CONFIG.social.twitter.url,
                BRAND_CONFIG.social.github.url
              ]
            })
          }}
        />

        {/* Structured Data - Website */}
        <Script
          id="structured-data-website"
          type="application/ld+json"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "WebSite",
              url: "https://onpiste.work/",
              name: "OnPiste",
              potentialAction: {
                "@type": "SearchAction",
                target: "https://onpiste.work/search?q={search_term_string}",
                "query-input": "required name=search_term_string"
              }
            })
          }}
        />

        {/* Structured Data - Site Navigation */}
        <Script
          id="structured-data-navigation"
          type="application/ld+json"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "SiteNavigationElement",
              name: "Main Navigation",
              url: "https://onpiste.work",
              hasPart: [
                {
                  "@type": "SiteNavigationElement",
                  name: "Features",
                  description:
                    "Discover OnPiste's powerful AI browser automation features",
                  url: "https://onpiste.work/#features"
                },
                {
                  "@type": "SiteNavigationElement",
                  name: "Documentation",
                  description: "Learn how to use OnPiste Chrome extension",
                  url: "https://onpiste.work/docs"
                },
                {
                  "@type": "SiteNavigationElement",
                  name: "Pricing",
                  description: "Flexible pricing plans for OnPiste users",
                  url: "https://onpiste.work/pricing"
                },
                {
                  "@type": "SiteNavigationElement",
                  name: "Integrations",
                  description:
                    "Explore integrations for OnPiste browser automation workflows",
                  url: "https://onpiste.work/integrations"
                },
                {
                  "@type": "SiteNavigationElement",
                  name: "Blog",
                  description:
                    "Tips, tutorials, and insights about AI browser automation",
                  url: "https://onpiste.work/blogs"
                },
                {
                  "@type": "SiteNavigationElement",
                  name: "Community",
                  description: "Join the OnPiste community on Discord",
                  url: BRAND_CONFIG.url.discord
                }
              ]
            })
          }}
        />

        {/* Structured Data - FAQ */}
        <Script
          id="structured-data-faq"
          type="application/ld+json"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "FAQPage",
              mainEntity: [
                {
                  "@type": "Question",
                  name: "How do I install the OnPiste Chrome extension?",
                  acceptedAnswer: {
                    "@type": "Answer",
                    text: "You can install OnPiste from the Chrome Web Store. Visit the Chrome Web Store page, click 'Add to Chrome'"
                  }
                },

                {
                  "@type": "Question",
                  name: "Is my data private when using OnPiste?",
                  acceptedAnswer: {
                    "@type": "Answer",
                    text: "Yes! OnPiste runs entirely in your local browser. Your credentials and browsing data never leave your machine. All automation happens client-side, and you connect directly to your chosen LLM provider."
                  }
                },
                {
                  "@type": "Question",
                  name: "What is the difference between free and premium features?",
                  acceptedAnswer: {
                    "@type": "Answer",
                    text: "The premium plan on this website provides additional benefits like usage analytics dashboard, priority support, and advanced features for power users."
                  }
                },
                {
                  "@type": "Question",
                  name: "How do the AI agents work together?",
                  acceptedAnswer: {
                    "@type": "Answer",
                    text: "OnPiste uses a multi-agent system where the Navigator handles web interactions, the Planner creates and adjusts task strategies, and the Validator ensures task completion. These agents collaborate through Chrome's messaging APIs to accomplish complex web automation tasks."
                  }
                },
                {
                  "@type": "Question",
                  name: "Which browsers are supported?",
                  acceptedAnswer: {
                    "@type": "Answer",
                    text: "OnPiste officially supports Chrome and Edge browsers. While it may work on other Chromium-based browsers, we recommend using Chrome or Edge for the best experience and guaranteed compatibility."
                  }
                }
              ]
            })
          }}
        />

        {/* Structured Data - SoftwareApplication */}
        <Script
          id="structured-data-software"
          type="application/ld+json"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "SoftwareApplication",
              name: "OnPiste",
              operatingSystem: "Chrome, Edge",
              applicationCategory: "BrowserApplication",
              description:
                "AI web automation tool that runs in your browser. Powerful alternative to ChatGPT Atlas with multi-agent system.",
              url: "https://onpiste.work",
              offers: {
                "@type": "Offer",
                price: "0",
                priceCurrency: "USD"
              },
              aggregateRating: {
                "@type": "AggregateRating",
                ratingValue: "4.8",
                ratingCount: "100"
              }
            })
          }}
        />
      </body>
    </html>
  );
}
