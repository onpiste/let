import { ArrowRight, Calendar, Clock } from "lucide-react";
import Link from "next/link";

import type { BlogPost, PostListItem } from "@/types/blog";

// Extract plain text from Portable Text
function extractTextFromPortableText(body: any[]): string {
  if (!body || !Array.isArray(body)) {
    return "";
  }

  return body
    .map((block) => {
      if (block._type === "block" && block.children) {
        return block.children.map((child: any) => child.text || "").join("");
      }
      return "";
    })
    .join(" ");
}

// Unified reading time estimation function
export function estimateReadingTime(post: BlogPost | PostListItem): string {
  let wordCount = 0;

  // Calculate based on article body content if available
  if (post.body && Array.isArray(post.body)) {
    const content = extractTextFromPortableText(post.body);
    wordCount = content.split(/\s+/).filter((word) => word.length > 0).length;
  } else {
    // If no body content, estimate based on title length (fallback)
    wordCount = post.title.split(" ").length * 50; // More reasonable estimation multiplier
  }

  // Assume 200 words per minute reading speed
  const readingTime = Math.max(1, Math.ceil(wordCount / 200));
  return `${readingTime} min read`;
}

// Get ISO string for use in time elements
export function getBlogDateISO(post: BlogPost | PostListItem): string | null {
  const dateString = post.publishedAt || post._createdAt;
  return dateString ? new Date(dateString).toISOString() : null;
}
// Unified date formatting function
function formatBlogDate(post: BlogPost | PostListItem, format: "short" | "long" = "short"): string {
  // Prefer publishedAt; fall back to _createdAt if not available
  const dateString = post.publishedAt || post._createdAt;

  if (!dateString) {
    return "No date";
  }

  const date = new Date(dateString);

  if (format === "long") {
    return date.toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  }

  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}
interface BlogCardProps {
  post: PostListItem;
  showDateISO?: boolean;
}

export function BlogCard({ post, showDateISO = false }: BlogCardProps) {
  return (
    <Link
      href={`/blog/${post.slug?.current || "no-slug"}`}
      className="group block bg-card rounded-xl overflow-hidden shadow-sm hover:shadow-md transition-all duration-300 hover:-translate-y-1 border border-border"
    >
      <div className="p-5">
        <div className="flex items-center gap-3 mb-3 text-xs text-muted-foreground">
          <div className="flex items-center gap-1">
            <Calendar className="w-3 h-3" />
            {showDateISO ? (
              <time dateTime={getBlogDateISO(post) || undefined}>
                {formatBlogDate(post, "short")}
              </time>
            ) : (
              <span>{formatBlogDate(post, "short")}</span>
            )}
          </div>
          <div className="flex items-center gap-1">
            <Clock className="w-3 h-3" />
            <span>{estimateReadingTime(post)}</span>
          </div>
        </div>

        <h3 className="text-lg  mb-3 text-foreground group-hover:text-primary transition-colors line-clamp-2">
          {post.title}
        </h3>

        <div className="inline-flex items-center text-sm font-medium text-primary group-hover:text-primary/80 transition-colors">
          Read more
          <ArrowRight className="w-3 h-3 ml-1 group-hover:translate-x-1 transition-transform" />
        </div>
      </div>
    </Link>
  );
}
