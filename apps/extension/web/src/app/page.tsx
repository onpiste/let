import type { Metadata } from "next";
import HomeClient from "./home-client";

export const metadata: Metadata = {
  title: "OnPiste - AI Browser Automation Extension",
  description:
    "AI web automation tool that runs in your browser. A powerful alternative to ChatGPT Atlas with multi-agent system. Automate web tasks with Chrome extension powered by Navigator, Planner, and Validator agents.",
  alternates: {
    canonical: "https://onpiste.work/",
  },
  openGraph: {
    title: "OnPiste - AI Browser Automation Extension",
    description:
      "AI web automation tool that runs in your browser. A powerful alternative to ChatGPT Atlas with multi-agent system. Automate web tasks with Chrome extension powered by Navigator, Planner, and Validator agents.",
    images: [
      {
        url: "/static/homepage-screenshot.webp",
        width: 1200,
        height: 630,
        alt: "OnPiste AI Browser Automation",
      },
    ],
    url: "https://onpiste.work/",
    type: "website",
    siteName: "OnPiste",
  },
  twitter: {
    card: "summary_large_image",
    title: "OnPiste - AI Browser Automation Extension",
    description:
      "AI web automation tool that runs in your browser. A powerful alternative to ChatGPT Atlas with multi-agent system. Automate web tasks with Chrome extension.",
    images: ["/static/homepage-screenshot.webp"],
  },
};

export default function Home() {
  return <HomeClient />;
}
