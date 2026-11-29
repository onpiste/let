import {
  SocialShareFooter,
  SocialShareSidebar
} from "@/components/blog/SocialShare";
import { Typography } from "@/components/typography";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { buttonVariants } from "@/components/ui/button";
import { BRAND_CONFIG } from "@/config/brand.config";
import {
  type Author,
  getAllBlogStaticPaths,
  getBlogForSlug
} from "@/lib/content";
import { ArrowLeftIcon } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

type PageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: PageProps) {
  const { slug } = await params;
  const res = await getBlogForSlug(slug);
  if (!res) {
    return {
      title: "Blog Post Not Found",
      description: "The requested blog post could not be found."
    };
  }
  const { frontmatter } = res;
  return {
    title: `${frontmatter.title} | ${BRAND_CONFIG.name} Blog`,
    description: frontmatter.description,
    keywords: [
      "Browser Automation",
      "AI Agents",
      "Chrome Extension",
      "Web Scraping",
      "Productivity Tools",
      "Multi-Agent System"
    ],
    authors: (frontmatter.authors || []).map((author) => ({
      name: author.username
    })),
    openGraph: {
      title: frontmatter.title,
      description: frontmatter.description,
      type: "article",
      publishedTime: frontmatter.date,
      authors: (frontmatter.authors || []).map((author) => author.username),
      ...(frontmatter.cover && {
        images: [
          {
            url: frontmatter.cover,
            width: 1200,
            height: 630,
            alt: frontmatter.title
          }
        ]
      })
    },
    twitter: {
      card: "summary_large_image",
      title: frontmatter.title,
      description: frontmatter.description,
      ...(frontmatter.cover && { images: [frontmatter.cover] })
    },
    alternates: {
      canonical: `/blogs/${slug}`
    }
  };
}

export async function generateStaticParams() {
  const val = getAllBlogStaticPaths();
  if (!val) {
    return [];
  }
  return val.map((it) => ({ slug: it }));
}

export default async function BlogPage({ params }: PageProps) {
  const { slug } = await params;
  const res = await getBlogForSlug(slug);
  if (!res) {
    notFound();
  }

  const currentUrl = `${BRAND_CONFIG.url.base}/blogs/${slug}`;

  // ✅ Prioritize detailed schema file, otherwise use simple fallback
  let schemaJsonLd: any;

  if (res.schema) {
    // Use detailed schema loaded from _schemas/ directory
    schemaJsonLd = res.schema;
  } else {
    // Fallback: use simple schema
    console.warn(`⚠️  No detailed schema found for: ${slug}, using fallback`);
    schemaJsonLd = {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "BlogPosting",
          headline: res.frontmatter.title,
          description: res.frontmatter.description,
          image: res.frontmatter.cover,
          datePublished: res.frontmatter.date,
          dateModified: res.frontmatter.date,
          author: res.frontmatter.authors?.map((author: Author) => ({
            "@type": "Person",
            name: author.username,
            url: author.handleUrl
          })),
          publisher: {
            "@type": "Organization",
            name: "OnPiste",
            logo: {
              "@type": "ImageObject",
              url: "https://onpiste.work/static/Onpiste.svg"
            }
          },
          mainEntityOfPage: {
            "@type": "WebPage",
            "@id": currentUrl
          }
        },
        {
          "@type": "BreadcrumbList",
          itemListElement: [
            {
              "@type": "ListItem",
              position: 1,
              name: "Home",
              item: BRAND_CONFIG.url.base
            },
            {
              "@type": "ListItem",
              position: 2,
              name: "Blog",
              item: `${BRAND_CONFIG.url.base}/blogs`
            },
            {
              "@type": "ListItem",
              position: 3,
              name: res.frontmatter.title,
              item: currentUrl
            }
          ]
        }
      ]
    };
  }

  return (
    <>
      {/* ✅ Inject schema - could be detailed or fallback */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(schemaJsonLd) }}
      />
      <div className="flex flex-1 gap-8">
        {/* Left side share buttons - desktop display */}
        <div className="hidden lg:block lg:w-[80px]">
          <SocialShareSidebar title={res.frontmatter.title} url={currentUrl} />
        </div>

        {/* Main content area */}
        <div className="sm:[95%] md:[75%] mx-auto flex-1 lg:w-[60%]">
          <Link
            className={buttonVariants({
              variant: "link",
              className: "!mx-0 !px-0 mb-7 !-ml-1 "
            })}
            href="/blogs"
          >
            <ArrowLeftIcon className="mr-1.5 h-4 w-4" /> Back to blog
          </Link>
          <div className="!w-full">
            <Typography>
              <div>{res.content}</div>
            </Typography>

            {/* Mobile share buttons - end of article */}
            <SocialShareFooter title={res.frontmatter.title} url={currentUrl} />
          </div>
        </div>
      </div>
    </>
  );
}

function _Authors({ authors }: { authors?: Author[] }) {
  return (
    <div className="flex flex-wrap items-center gap-8">
      {(authors || []).map((author) => {
        return (
          <Link
            href={author.handleUrl}
            className="flex items-center gap-2"
            key={author.username}
          >
            <Avatar className="h-10 w-10">
              <AvatarImage src={author.avatar} />
              <AvatarFallback>
                {author.username.slice(0, 2).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <div className="">
              <p className="text-sm font-medium">{author.username}</p>
              <p className="font-code text-[13px] text-muted-foreground">
                @{author.handle}
              </p>
            </div>
          </Link>
        );
      })}
    </div>
  );
}
