import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { BRAND_CONFIG } from "@/config/brand.config";
import {
  type Author,
  type BlogMdxFrontmatter,
  getAllBlogs
} from "@/lib/content";
import { formatDate, stringToDate } from "@/lib/utils";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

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
    "productivity tools"
  ],
  alternates: {
    canonical: `${BRAND_CONFIG.url.base}/blogs`
  },
  openGraph: {
    title: `${BRAND_CONFIG.name} Blog - AI Browser Automation Insights`,
    description: `Discover the latest insights, tutorials, and updates from ${BRAND_CONFIG.name}.`,
    type: "website",
    url: `${BRAND_CONFIG.url.base}/blogs`,
    siteName: BRAND_CONFIG.name
  },
  twitter: {
    card: "summary_large_image",
    title: `${BRAND_CONFIG.name} Blog`,
    description: "Latest insights and tutorials for AI browser automation."
  }
};

export default async function BlogIndexPage() {
  const blogs = (await getAllBlogs())
    .filter((blog) => blog.frontmatter.listed !== false)
    .sort((a, b) => {
      const pinnedDelta =
        Number(Boolean(b.frontmatter.pinned)) -
        Number(Boolean(a.frontmatter.pinned));
      if (pinnedDelta !== 0) {
        return pinnedDelta;
      }
      return (
        stringToDate(b.frontmatter.date).getTime() -
        stringToDate(a.frontmatter.date).getTime()
      );
    });
  return (
    <div className="mx-auto flex min-h-[88vh] w-full flex-col gap-1 pt-2 sm:min-h-[91vh]">
      <div className="my-6 flex flex-col gap-2">
        <h1 className="text-3xl">The latest blogs of this product</h1>
        <p className="text-muted-foreground">
          All the latest blogs and news, straight from the team.
        </p>
      </div>
      <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-8 md:grid-cols-3">
        {blogs.map((blog) => (
          <BlogCard
            {...blog.frontmatter}
            slug={blog.slug || ""}
            key={blog.slug}
          />
        ))}
      </div>
    </div>
  );
}

function BlogCard({
  date,
  title,
  slug,
  cover,
  pinned
}: BlogMdxFrontmatter & { slug: string }) {
  return (
    <Link
      href={`/blogs/${slug}`}
      className="flex min-h-[400px] flex-col items-start gap-2 rounded-md py-5"
    >
      {cover && (
        <div className="w-full">
          <Image
            src={cover}
            alt={`${title} - OnPiste Blog Cover Image`}
            width={400}
            height={300}
            quality={95}
            className="h-[300px] w-[400px] rounded-md border object-cover"
          />
        </div>
      )}
      {pinned && (
        <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium tracking-wide text-amber-700 uppercase">
          Pinned
        </span>
      )}
      <h3 className="text-md my-2 pr-6">{title}</h3>
      <div className="mt-auto flex w-full items-center justify-between">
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
          className={`inline-block h-9 w-9 border-2 border-background ${
            index !== 0 ? "-ml-3" : ""
          } `}
        >
          <AvatarImage src={user.avatar} alt={user.username} />
          <AvatarFallback>
            {user.username.slice(0, 2).toUpperCase()}
          </AvatarFallback>
        </Avatar>
      ))}
      {remainingUsers > 0 && (
        <Avatar className="-ml-3 inline-block border-2 border-background transition-transform hover:translate-y-1">
          <AvatarFallback>+{remainingUsers}</AvatarFallback>
        </Avatar>
      )}
    </div>
  );
}
