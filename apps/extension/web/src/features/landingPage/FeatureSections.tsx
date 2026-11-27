"use client";

import Image from "next/image";
import Link from "next/link";
import { SiLogseq, SiNotion } from "react-icons/si";
import { Button } from "@/components/ui/button";
import { BRAND_CONFIG } from "@/config/brand.config";

interface Feature {
  id: number;
  title: string;
  description: string;
  useCases: string[];
  mediaType: "image" | "video";
  image?: string;
  videoID?: string;
  alt: string;
  imageFirst: boolean;
}

const MainFeatures: Feature[] = [
  {
    id: 1,
    title: "Natural Language Automation",
    description: "Just type what you want in plain English. No coding required.",
    useCases: [
      "Fill out forms automatically",
      "Search and navigate with natural language",
      "Complete repetitive tasks",
    ],
    mediaType: "video",
    videoID: "YGpQbYQDs14",
    alt: "Natural language automation",
    imageFirst: true,
  },
  {
    id: 2,
    title: "Smart Data Extraction",
    description:
      "Extract tables, lists, and structured data automatically. Export to CSV or Excel.",
    useCases: [
      "Extract product prices from e-commerce sites",
      "Export tables to Excel",
      "Collect research data",
    ],
    mediaType: "video",
    videoID: "i97dqq8H_Lo",
    alt: "Data extraction",
    imageFirst: true,
  },
  {
    id: 3,
    title: "Auto Summary",
    description:
      "Summarize web pages automatically. No subscription fees. Complete control over costs.",
    useCases: [
      "Quickly understand long articles",
      "Summarize research papers",
      "Get key points from news",
    ],
    mediaType: "video",
    videoID: "9Bldb4Cri-g",
    alt: "Auto summary",
    imageFirst: true,
  },
  {
    id: 4,
    title: "Multi-Tab Automation",
    description: "Run tasks across multiple browser tabs seamlessly. Maintain context everywhere.",
    useCases: [
      "Collect data from multiple websites",
      "Compare prices across platforms",
      "Coordinate multi-site workflows",
    ],
    mediaType: "video",
    videoID: "Tvx_s3y9WEg",
    alt: "Multi-tab automation",
    imageFirst: true,
  },
  {
    id: 5,
    title: "MCP Protocol Support",
    description:
      "Connect to Model Context Protocol servers. Extend AI capabilities with external tools, databases, and services while maintaining local privacy.",
    useCases: ["Connect to databases", "Integrate external APIs", "Extend AI capabilities"],
    mediaType: "video",
    videoID: "MkyE35VwEaU",
    alt: "MCP protocol integration",
    imageFirst: true,
  },
  {
    id: 6,
    title: "Local Chrome Nano AI Model",
    description:
      "Use Chrome's built-in Gemini Nano AI model completely free. No API keys required, runs entirely on your device with zero cost and maximum privacy. Perfect for users who want AI automation without any external dependencies.",
    useCases: ["Privacy-sensitive tasks", "Offline automation", "Zero-cost AI automation"],
    mediaType: "video",
    videoID: "1kQewEPG4lY", // Please replace with actual YouTube video ID
    alt: "Chrome Nano AI local model",
    imageFirst: true,
  },
] as const;

function FeatureSections() {
  return (
    <div
      id="features"
      className="w-full max-w-7xl mx-auto flex flex-col items-center gap-16 py-20 px-4"
    >
      {/* Header Section */}
      <div className="text-center space-y-4 max-w-3xl mx-auto">
        <h2 className="text-4xl md:text-5xl  text-foreground">Powerful Features</h2>
        <p className="text-lg text-muted-foreground">
          Everything you need to automate web tasks with AI
        </p>
      </div>

      {/* Features List */}
      <div className="w-full space-y-20">
        {MainFeatures.map((feature, index) => (
          <div
            key={feature.id}
            className={`grid grid-cols-1 lg:grid-cols-2 gap-12 items-center ${
              feature.imageFirst ? "" : "lg:grid-flow-dense"
            }`}
          >
            {/* Media (Image or Video) */}
            <div className={`w-full ${feature.imageFirst ? "lg:order-1" : "lg:order-2"}`}>
              <div className="relative overflow-hidden rounded-xl bg-card aspect-[16/9] shadow-lg">
                {feature.mediaType === "video" && feature.videoID ? (
                  <iframe
                    src={`https://www.youtube.com/embed/${feature.videoID}?rel=0&modestbranding=1&mute=1&start=1`}
                    title={feature.alt}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowFullScreen
                    loading="lazy"
                    className="absolute inset-0 w-full h-full border-0"
                    referrerPolicy="strict-origin-when-cross-origin"
                  />
                ) : feature.image ? (
                  <Image
                    src={feature.image}
                    alt={feature.alt}
                    className="object-cover"
                    fill
                    sizes="(max-width: 1024px) 100vw, 50vw"
                    priority={index < 2}
                  />
                ) : null}
              </div>
            </div>

            {/* Content */}
            <div className={`w-full space-y-6 ${feature.imageFirst ? "lg:order-2" : "lg:order-1"}`}>
              <h3 className="text-3xl text-foreground">{feature.title}</h3>
              <p className="text-lg text-muted-foreground leading-relaxed">{feature.description}</p>

              {/* Use Cases */}
              <div className="space-y-2">
                <h4 className="font-semibold text-foreground">Use Cases:</h4>
                <ul className="space-y-2">
                  {feature.useCases.map((useCase) => (
                    <li
                      key={`${feature.id}-${useCase}`}
                      className="flex items-start gap-2 text-muted-foreground"
                    >
                      <span className="text-primary">•</span>
                      <span>{useCase}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {index === 0 && (
                <Button
                  variant="default"
                  size="default"
                  className="shadow-none"
                  onClick={() => window.open(BRAND_CONFIG.url.chromeExtension, "_blank")}
                >
                  Try It Now
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Integrations Section */}
      <div className="w-full mx-auto">
        <div className="relative bg-card rounded-2xl p-8 md:p-16 shadow-lg overflow-hidden">
          {/* Gradient Background Decorations */}
          <div className="absolute inset-0 overflow-hidden pointer-events-none">
            <div className="absolute -top-20 -right-20 w-64 h-64 bg-gradient-to-br from-blue-200/30 to-purple-200/30 rounded-full blur-3xl" />
            <div className="absolute -bottom-20 -left-20 w-64 h-64 bg-gradient-to-tr from-pink-200/30 to-orange-200/30 rounded-full blur-3xl" />
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-gradient-to-r from-cyan-200/20 to-blue-200/20 rounded-full blur-3xl" />
          </div>

          <div className="relative grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            {/* Left: Text Content */}
            <div className="space-y-6">
              <h3 className="text-3xl md:text-4xl font-bold text-foreground leading-tight">
                Works with your favorite tools
              </h3>
              <p className="text-lg text-muted-foreground leading-relaxed">
                {BRAND_CONFIG.name} runs directly in your browser, so it works seamlessly with any
                web app—no API keys or complex setup required.
              </p>
            </div>

            {/* Right: Integration Badges */}
            <div className="relative">
              <div className="flex flex-wrap gap-3 justify-start lg:justify-end">
                <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-muted/50 hover:bg-muted/70 transition-colors text-sm font-medium text-foreground">
                  <SiNotion className="w-4 h-4 flex-shrink-0" />
                  <span>Notion</span>
                </div>
                <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-muted/50 hover:bg-muted/70 transition-colors text-sm font-medium text-foreground">
                  <SiLogseq className="w-4 h-4 flex-shrink-0" />
                  <span>Logseq</span>
                </div>
              </div>
              <p className="text-sm text-muted-foreground mt-6 text-left lg:text-right">
                More integrations <span className="font-semibold text-foreground">coming soon</span>
                .{" "}
                <Link href="/integrations" className="text-primary hover:underline">
                  View all integrations
                </Link>
                . Have a request?{" "}
                <a
                  href={BRAND_CONFIG.url.discord}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary hover:underline"
                >
                  Let us know
                </a>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default FeatureSections;
