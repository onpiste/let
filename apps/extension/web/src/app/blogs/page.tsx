import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { BRAND_CONFIG } from "@/config/brand.config";
import { type Author, type BlogMdxFrontmatter, getAllBlogs } from "@/lib/content";
import { formatDate, stringToDate } from "@/lib/utils";

export const metadata: Metadata = {
  title: `${BRAND_CONFIG.name} Blog - AI Browser Automation Insights`,
  description: `Discover the latest insights, tutorials, and updates from ${BRAND_CONFIG.name}. Learn about AI-powered browser automation, multi-agent systems, and productivity tips.`,
  keywords: [
    "browser automation blog",
    "AI agents",
    "OnPiste blog",
    "browser automation tutorials",
    "Chrome extension",
    "web scraping",
    "AI automation",
    "productivity tools",
  ],
  alternates: {
    canonical: `${BRAND_CONFIG.url.base}/blogs`,
  },
  openGraph: {
    title: `${BRAND_CONFIG.name} Blog - AI Browser Automation Insights`,
    description: `Discover the latest insights, tutorials, and updates from ${BRAND_CONFIG.name}.`,
    type: "website",
    url: `${BRAND_CONFIG.url.base}/blogs`,
    siteName: BRAND_CONFIG.name,
  },
  twitter: {
    card: "summary_large_image",
    title: `${BRAND_CONFIG.name} Blog`,
    description: "Latest insights and tutorials for AI browser automation.",
  },
};

export default async function BlogIndexPage() {
  const blogs = (await getAllBlogs())
    .filter((blog) => blog.frontmatter.listed !== false)
    .sort((a, b) => {
      const pinnedDelta =
        Number(Boolean(b.frontmatter.pinned)) - Number(Boolean(a.frontmatter.pinned));
      if (pinnedDelta !== 0) {
        return pinnedDelta;
      }
      return (
        stringToDate(b.frontmatter.date).getTime() - stringToDate(a.frontmatter.date).getTime()
      );
    });
  return (
    <div className="w-full mx-auto flex flex-col gap-1 sm:min-h-[91vh] min-h-[88vh] pt-2">
      <div className="my-6 flex flex-col gap-2">
        <h1 className="text-3xl">The latest blogs of this product</h1>
        <p className="text-muted-foreground">
          All the latest blogs and news, straight from the team.
        </p>
      </div>
      <div className="grid md:grid-cols-3 sm:grid-cols-2 grid-cols-1 sm:gap-8 gap-4 mb-5">
        {blogs.map((blog) => (
          <BlogCard {...blog.frontmatter} slug={blog.slug || ""} key={blog.slug} />
        ))}
      </div>
    </div>
  );
}

function BlogCard({ date, title, slug, cover, pinned }: BlogMdxFrontmatter & { slug: string }) {
  return (
    <Link
      href={`/blogs/${slug}`}
      className="flex flex-col gap-2 items-start rounded-md py-5 min-h-[400px]"
    >
      {cover && (
        <div className="w-full">
          <Image
            src={cover}
            alt={`${title} - OnPiste Blog Cover Image`}
            width={400}
            height={300}
            quality={95}
            className="w-[400px] h-[300px] rounded-md object-cover border"
          />
        </div>
      )}
      {pinned && (
        <span className="text-[11px] font-medium uppercase tracking-wide text-amber-700 bg-amber-50 border border-amber-200 rounded-full px-2 py-0.5">
          Pinned
        </span>
      )}
      <h3 className="text-md my-2 pr-6">{title}</h3>
      <div className="flex items-center justify-between w-full mt-auto">
        <p className="text-[13px] text-muted-foreground">{formatDate(date)}</p>
        {/* <AvatarGroup users={authors} /> */}
      </div>
    </Link>
  );
}

function _AvatarGroup({ users, max = 4 }: { users?: Author[]; max?: number }) {
  const displayUsers = (users || []).slice(0, max);
  const remainingUsers = Math.max((users || []).length - max, 0);

  return (
    <div className="flex items-center">
      {displayUsers.map((user, index) => (
        <Avatar
          key={user.username}
          className={`inline-block border-2 w-9 h-9 border-background ${
            index !== 0 ? "-ml-3" : ""
          } `}
        >
          <AvatarImage src={user.avatar} alt={user.username} />
          <AvatarFallback>{user.username.slice(0, 2).toUpperCase()}</AvatarFallback>
        </Avatar>
      ))}
      {remainingUsers > 0 && (
        <Avatar className="-ml-3 inline-block border-2 border-background hover:translate-y-1 transition-transform">
          <AvatarFallback>+{remainingUsers}</AvatarFallback>
        </Avatar>
      )}
    </div>
  );
}
