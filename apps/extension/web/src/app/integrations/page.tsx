import { BRAND_CONFIG } from "@/config/brand.config";
import type { Metadata } from "next";
import { SiLogseq, SiNotion } from "react-icons/si";

const INTEGRATIONS = [
  {
    name: "Notion",
    icon: SiNotion,
    description:
      "Push web notes, research summaries, and extracted tables into your Notion workspace."
  },
  {
    name: "Logseq",
    icon: SiLogseq,
    description:
      "Save captured web knowledge directly into your Logseq graph for connected thinking."
  }
] as const;

export const metadata: Metadata = {
  title: `Integrations - ${BRAND_CONFIG.name}`,
  description:
    "Connect OnPiste with your favorite tools. Current integrations include Notion and Logseq.",
  alternates: {
    canonical: `${BRAND_CONFIG.url.base}/integrations`
  },
  openGraph: {
    title: `Integrations - ${BRAND_CONFIG.name}`,
    description:
      "Connect OnPiste with your favorite tools like Notion and Logseq.",
    url: `${BRAND_CONFIG.url.base}/integrations`,
    type: "website",
    siteName: BRAND_CONFIG.name
  }
};

export default function IntegrationsPage() {
  return (
    <section className="w-full bg-white dark:bg-background">
      <div className="mx-auto max-w-[1280px] px-4 py-16 md:py-20">
        <div className="mx-auto max-w-3xl text-center">
          <h1 className="text-4xl text-foreground md:text-5xl">Integrations</h1>
          <p className="mt-4 text-lg text-muted-foreground">
            Extend your browser automations with tools you already use.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-2">
          {INTEGRATIONS.map((integration) => (
            <article
              key={integration.name}
              className="bg-card hover:bg-accent/20 rounded-2xl border border-border p-6 shadow-sm transition-colors md:p-8"
            >
              <div className="flex items-center gap-4">
                <integration.icon
                  className="h-12 w-12"
                  aria-label={`${integration.name} logo`}
                />
                <h2 className="text-2xl text-foreground">{integration.name}</h2>
              </div>
              <p className="mt-4 leading-relaxed text-muted-foreground">
                {integration.description}
              </p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
