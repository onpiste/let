import { promises as fs } from "node:fs";
import path from "node:path";

/**
 * Auto-generate blog Schema files
 * Usage:
 *   pnpm exec tsx scripts/generate-blog-schema.ts [blog-filename]
 *   pnpm exec tsx scripts/generate-blog-schema.ts --check-all
 */

type BlogFrontmatter = {
  title: string;
  description: string;
  date: string;
  modified?: string;
  cover?: string;
  coverAlt?: string;
  canonical?: string;
  keywords?: string[];
  authors?: Array<{
    avatar?: string;
    handle: string;
    username: string;
    handleUrl: string;
  }>;
};

// Extract frontmatter from Markdown content
function extractFrontmatter(content: string): Partial<BlogFrontmatter> {
  const frontmatterMatch = content.match(/^---\n([\s\S]*?)\n---/);
  if (!frontmatterMatch) {
    return {};
  }

  const frontmatterText = frontmatterMatch[1];
  if (!frontmatterText) {
    return {};
  }

  const frontmatter: Record<string, any> = {};
  const lines = frontmatterText.split("\n");
  let currentKey = "";
  let inArray = false;

  for (const line of lines) {
    if (line.trim().startsWith("-") && inArray) {
      // Array item
      const value = line.trim().slice(1).trim();
      if (typeof frontmatter[currentKey] === "object") {
        frontmatter[currentKey].push(value.replace(/^["']|["']$/g, ""));
      }
    } else if (line.includes(":")) {
      // Key-value pair
      const colonIndex = line.indexOf(":");
      const key = line.slice(0, colonIndex).trim();
      const value = line.slice(colonIndex + 1).trim();

      if (!value || value === "") {
        // Next line is array
        currentKey = key;
        frontmatter[key] = [];
        inArray = true;
      } else {
        currentKey = key;
        inArray = false;
        // Clean quotes
        frontmatter[key] = value.replace(/^["']|["']$/g, "");
      }
    }
  }

  return frontmatter;
}

// Generate Schema.org Article structure
function generateArticleSchema(
  slug: string,
  frontmatter: Partial<BlogFrontmatter>
): object {
  const baseUrl = "https://onpiste.work";
  const blogUrl = `${baseUrl}/blogs/${slug}`;
  const datePublished = frontmatter.date
    ? new Date(frontmatter.date).toISOString()
    : new Date().toISOString();
  const dateModified = frontmatter.modified
    ? new Date(frontmatter.modified).toISOString()
    : datePublished;

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Article",
        "@id": `${blogUrl}#article`,
        name: frontmatter.title || "Untitled Article",
        headline: frontmatter.title || "Untitled Article",
        description: frontmatter.description || "",
        image: frontmatter.cover
          ? {
              "@type": "ImageObject",
              url: frontmatter.cover.startsWith("http")
                ? frontmatter.cover
                : `${baseUrl}${frontmatter.cover}`,
              width: 1200,
              height: 630
            }
          : {
              "@type": "ImageObject",
              url: `${baseUrl}/static/nano-ai.jpg`,
              width: 1200,
              height: 630
            },
        datePublished,
        dateModified,
        author: {
          "@type": "Organization",
          name: "OnPiste Team",
          url: baseUrl
        },
        publisher: {
          "@type": "Organization",
          name: "Onpiste",
          url: baseUrl,
          logo: {
            "@type": "ImageObject",
            url: `${baseUrl}/logo.png`,
            width: 600,
            height: 60
          }
        },
        mainEntityOfPage: {
          "@type": "WebPage",
          "@id": blogUrl
        },
        keywords: frontmatter.keywords || [],
        isAccessibleForFree: true
      }
    ]
  };
}

// Check and generate schema for single blog
async function generateSchemaForBlog(blogFilename: string): Promise<boolean> {
  const blogsDir = path.join(process.cwd(), "contents/blogs");
  const schemasDir = path.join(blogsDir, "_schemas");
  const blogPath = path.join(blogsDir, blogFilename);

  // Ensure _schemas directory exists
  await fs.mkdir(schemasDir, { recursive: true });

  // Check if blog file exists
  try {
    await fs.access(blogPath);
  } catch {
    console.error(`❌ Blog file does not exist: ${blogFilename}`);
    return false;
  }

  // Read blog content
  const content = await fs.readFile(blogPath, "utf-8");
  const frontmatter = extractFrontmatter(content);

  // Generate slug (remove .md or .mdx extension)
  const slug = blogFilename.replace(/\.(md|mdx)$/, "");

  // Generate schema
  const schema = generateArticleSchema(slug, frontmatter);

  // Write schema file
  const schemaPath = path.join(schemasDir, `${slug}-schema.json`);
  await fs.writeFile(schemaPath, JSON.stringify(schema, null, 2));
  return true;
}

// Check all blogs and generate missing schemas
async function checkAndGenerateAllSchemas(): Promise<void> {
  const blogsDir = path.join(process.cwd(), "contents/blogs");
  const schemasDir = path.join(blogsDir, "_schemas");

  // Read all blog files
  const files = await fs.readdir(blogsDir);
  const blogFiles = files.filter(
    (file) =>
      (file.endsWith(".md") || file.endsWith(".mdx")) &&
      file.match(/^[0-9]{2}-/)
  );

  let _missingCount = 0;
  let generatedCount = 0;

  for (const blogFile of blogFiles) {
    const slug = blogFile.replace(/\.(md|mdx)$/, "");
    const schemaPath = path.join(schemasDir, `${slug}-schema.json`);

    try {
      await fs.access(schemaPath);
    } catch {
      _missingCount++;

      const success = await generateSchemaForBlog(blogFile);
      if (success) {
        generatedCount++;
      }
    }
  }

  if (generatedCount > 0) {
  }
}

// Main function
async function main() {
  const args = process.argv.slice(2);

  if (args.length === 0 || args[0] === "--help" || args[0] === "-h") {
    process.exit(0);
  }

  if (args[0] === "--check-all") {
    await checkAndGenerateAllSchemas();
  } else {
    const blogFilename = args[0];
    if (!blogFilename) {
      console.error("❌ Error: Please provide blog filename");
      process.exit(1);
    }
    await generateSchemaForBlog(blogFilename);
  }
}

// Run script
if (require.main === module) {
  main().catch((error) => {
    console.error("❌ Schema generation failed:", error);
    process.exit(1);
  });
}

export { checkAndGenerateAllSchemas, generateSchemaForBlog };
