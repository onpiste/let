import { notFound } from "next/navigation";

import DocsBreadcrumb from "@/components/docs-breadcrumb";
import Pagination from "@/components/pagination";
import Toc from "@/components/toc";
import { Typography } from "@/components/typography";
import { BRAND_CONFIG } from "@/config/brand.config";
import { getDocsForSlug } from "@/lib/content";
import { page_routes } from "@/lib/routes-config";

// Docs pages are statically generated at build time
// so they don't need edge runtime and can use Node.js APIs during build

type PageProps = {
  params: Promise<{ slug?: string[] }>;
};

export default async function DocsPage({ params }: PageProps) {
  const { slug = [] } = await params;
  const pathName = slug.join("/");
  const res = await getDocsForSlug(pathName);

  if (!res) {
    notFound();
  }

  // Breadcrumb Schema for SEO
  const breadcrumbItems = [
    {
      "@type": "ListItem",
      position: 1,
      name: "Home",
      item: BRAND_CONFIG.url.base,
    },
    {
      "@type": "ListItem",
      position: 2,
      name: "Documentation",
      item: `${BRAND_CONFIG.url.base}/docs`,
    },
  ];

  // Add intermediate breadcrumb items for nested paths
  slug.forEach((segment, index) => {
    const path = slug.slice(0, index + 1).join("/");
    breadcrumbItems.push({
      "@type": "ListItem",
      position: 3 + index,
      name: segment.charAt(0).toUpperCase() + segment.slice(1).replace(/-/g, " "),
      item: `${BRAND_CONFIG.url.base}/docs/${path}`,
    });
  });

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: breadcrumbItems,
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <div className="flex items-start gap-10">
        <div className="flex-[3] pt-10">
          <DocsBreadcrumb paths={slug} />
          <Typography>
            <h1 className="text-3xl -mt-2">{res.frontmatter.title}</h1>
            <p className="-mt-4 text-muted-foreground text-[16.5px]">
              {res.frontmatter.description}
            </p>
            <div>{res.content}</div>
            <Pagination pathname={pathName} />
          </Typography>
        </div>
        <Toc path={pathName} />
      </div>
    </>
  );
}

export async function generateMetadata({ params }: PageProps) {
  const { slug = [] } = await params;
  const pathName = slug.join("/");
  const res = await getDocsForSlug(pathName);
  if (!res) {
    return null;
  }
  const { frontmatter } = res;
  const url = `${BRAND_CONFIG.url.base}/docs/${pathName}`;

  return {
    title: `${frontmatter.title} | ${BRAND_CONFIG.name} Documentation`,
    description: frontmatter.description,
    keywords: [
      "OnPiste documentation",
      "browser automation guide",
      "AI agents tutorial",
      "Chrome extension docs",
      "web automation how-to",
      frontmatter.title,
    ],
    alternates: {
      canonical: url,
    },
    openGraph: {
      title: `${frontmatter.title} | ${BRAND_CONFIG.name} Documentation`,
      description: frontmatter.description,
      url: url,
      type: "article",
      siteName: BRAND_CONFIG.name,
    },
    twitter: {
      card: "summary",
      title: `${frontmatter.title} | ${BRAND_CONFIG.name} Documentation`,
      description: frontmatter.description,
    },
  };
}

export function generateStaticParams() {
  return page_routes.map((item) => ({
    slug: item.href.split("/").slice(1),
  }));
}
