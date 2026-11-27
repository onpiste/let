import generatedContent from "./generated-content.json";
import { parseMarkdown } from "./markdown-simple";

// Types for content access
export type BaseMdxFrontmatter = {
  title: string;
  description: string;
};

export type Author = {
  avatar?: string;
  handle: string;
  username: string;
  handleUrl: string;
};

export type BlogMdxFrontmatter = BaseMdxFrontmatter & {
  date: string;
  authors: Author[];
  cover: string;
  listed?: boolean;
  pinned?: boolean;
};

export type TocItem = {
  level: number;
  text: string;
  href: string;
};

export type DocContent = {
  frontmatter: BaseMdxFrontmatter;
  content: React.ReactElement;
  toc: TocItem[];
};

export type BlogContent = {
  frontmatter: BlogMdxFrontmatter;
  content: React.ReactElement;
  schema?: object; // ✅ Add schema field
};

// Type-safe access to generated content
const content = generatedContent as unknown as {
  docs: Array<{
    slug: string;
    frontmatter: BaseMdxFrontmatter;
    content: string; // Raw MDX string
    toc: TocItem[];
  }>;
  blogs: Array<{
    slug: string;
    frontmatter: BlogMdxFrontmatter;
    content: string; // Raw MDX string
    schema?: object; // Add schema field data
  }>;
};

/**
 * Get documentation content for a specific slug
 * @param slug - The documentation slug (e.g., "getting-started/introduction")
 * @returns Documentation content with frontmatter, compiled MDX, and TOC
 */
export async function getDocsForSlug(slug: string): Promise<DocContent | null> {
  const doc = content.docs.find((d) => d.slug === slug);
  if (!doc) {
    return null;
  }

  const compiled = await parseMarkdown<BaseMdxFrontmatter>(doc.content);

  return {
    frontmatter: compiled.frontmatter,
    content: compiled.content,
    toc: doc.toc,
  };
}

/**
 * Get table of contents for a specific documentation slug
 * @param slug - The documentation slug
 * @returns Array of TOC items
 */
export function getDocsTocs(slug: string): TocItem[] {
  const doc = content.docs.find((d) => d.slug === slug);
  return doc?.toc || [];
}

/**
 * Get all blog posts metadata and content
 * @returns Array of all blog posts
 */
export async function getAllBlogs(): Promise<Array<BlogContent & { slug: string }>> {
  const blogs = await Promise.all(
    content.blogs.map(async (blog) => {
      const compiled = await parseMarkdown<BlogMdxFrontmatter>(blog.content);
      return {
        slug: blog.slug,
        frontmatter: compiled.frontmatter,
        content: compiled.content,
      };
    }),
  );

  return blogs;
}

/**
 * Get a specific blog post by slug
 * @param slug - The blog post slug
 * @returns Blog post content or null if not found
 */
export async function getBlogForSlug(
  slug: string,
): Promise<(BlogContent & { slug: string }) | null> {
  const blog = content.blogs.find((b) => b.slug === slug);
  if (!blog) {
    return null;
  }

  const compiled = await parseMarkdown<BlogMdxFrontmatter>(blog.content);

  return {
    slug: blog.slug,
    frontmatter: compiled.frontmatter,
    content: compiled.content,
    schema: blog.schema, // Return schema data
  };
}

/**
 * Get all blog slugs for static generation
 * @returns Array of blog slugs
 */
export function getAllBlogStaticPaths(): string[] {
  return content.blogs.map((blog) => blog.slug);
}

/**
 * Get all documentation slugs for static generation
 * @returns Array of documentation slugs
 */
function _getAllDocsStaticPaths(): string[] {
  return content.docs.map((doc) => doc.slug);
}
