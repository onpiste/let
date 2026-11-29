import { promises as fs } from "node:fs";
import path from "node:path";

// Simple content generator that creates basic structure
// This avoids complex MDX compilation issues during development

type BaseMdxFrontmatter = {
  title: string;
  description: string;
};

type BlogMdxFrontmatter = BaseMdxFrontmatter & {
  date: string;
  authors: Array<{
    avatar?: string;
    handle: string;
    username: string;
    handleUrl: string;
  }>;
  cover: string;
};

type GeneratedDoc = {
  slug: string;
  frontmatter: BaseMdxFrontmatter;
  content: string;
  toc: Array<{
    level: number;
    text: string;
    href: string;
  }>;
};

type GeneratedBlog = {
  slug: string;
  frontmatter: BlogMdxFrontmatter;
  content: string;
  schema?: object; // ✅ Add schema field
};

type GeneratedContent = {
  docs: GeneratedDoc[];
  blogs: GeneratedBlog[];
};

// Extract frontmatter from MDX content
function extractFrontmatter(content: string) {
  const frontmatterMatch = content.match(/^---\n([\s\S]*?)\n---/);
  if (!frontmatterMatch) {
    return {};
  }

  const frontmatterText = frontmatterMatch[1];
  if (!frontmatterText) {
    return {};
  }

  const frontmatter: Record<string, any> = {};

  frontmatterText.split("\n").forEach((line) => {
    const [key, ...valueParts] = line.split(":");
    if (key && valueParts.length > 0) {
      const value = valueParts.join(":").trim();
      // Handle different value types
      if (value.startsWith("[") && value.endsWith("]")) {
        // Array parsing (simplified)
        frontmatter[key.trim()] = [];
      } else if (value.startsWith('"') && value.endsWith('"')) {
        frontmatter[key.trim()] = value.slice(1, -1);
      } else {
        frontmatter[key.trim()] = value;
      }
    }
  });

  return frontmatter;
}

// Extract table of contents from MDX content
function extractToc(rawMdx: string) {
  const headingsRegex = /^(#{2,4})\s(.+)$/gm;
  let match: RegExpExecArray | null;
  const extractedHeadings = [];

  match = headingsRegex.exec(rawMdx);
  while (match !== null) {
    const headingLevel = match[1]?.length || 0;
    const headingText = match[2]?.trim() || "";
    const slug = sluggify(headingText);
    extractedHeadings.push({
      level: headingLevel,
      text: headingText,
      href: `#${slug}`
    });
    match = headingsRegex.exec(rawMdx);
  }
  return extractedHeadings;
}

function sluggify(text: string) {
  const slug = text.toLowerCase().replace(/\s+/g, "-");
  return slug.replace(/[^a-z0-9-]/g, "");
}

async function generateDocsContent(): Promise<GeneratedDoc[]> {
  const docsDir = path.join(process.cwd(), "contents/docs");
  const docs: GeneratedDoc[] = [];

  async function processDirectory(dirPath: string, baseSlug: string = "") {
    const entries = await fs.readdir(dirPath, { withFileTypes: true });

    for (const entry of entries) {
      const fullPath = path.join(dirPath, entry.name);

      if (entry.isDirectory()) {
        const newBaseSlug = baseSlug ? `${baseSlug}/${entry.name}` : entry.name;
        await processDirectory(fullPath, newBaseSlug);
      } else if (entry.name === "index.md" || entry.name === "index.mdx") {
        try {
          const rawMdx = await fs.readFile(fullPath, "utf-8");
          const frontmatter = extractFrontmatter(rawMdx) as BaseMdxFrontmatter;
          const toc = extractToc(rawMdx);

          // For now, just store the raw content - it will be compiled at runtime
          docs.push({
            slug: baseSlug,
            frontmatter: frontmatter,
            content: rawMdx, // Store raw MDX for now
            toc
          });
        } catch (error) {
          console.error(`Error processing ${fullPath}:`, error);
        }
      }
    }
  }

  await processDirectory(docsDir);
  return docs;
}

async function generateBlogsContent(): Promise<GeneratedBlog[]> {
  const blogsDir = path.join(process.cwd(), "contents/blogs");
  const schemasDir = path.join(blogsDir, "_schemas");
  const blogs: GeneratedBlog[] = [];

  try {
    const files = await fs.readdir(blogsDir);

    for (const file of files) {
      if (file.endsWith(".md") || file.endsWith(".mdx")) {
        try {
          const filePath = path.join(blogsDir, file);
          const rawMdx = await fs.readFile(filePath, "utf-8");
          const frontmatter = extractFrontmatter(rawMdx) as BlogMdxFrontmatter;

          const slug = file.split(".")[0] || file;

          // ✅ Read corresponding schema file
          let schema: object | undefined;
          const schemaPath = path.join(schemasDir, `${slug}-schema.json`);
          try {
            const schemaContent = await fs.readFile(schemaPath, "utf-8");
            schema = JSON.parse(schemaContent);
          } catch (_schemaError) {
            console.warn(`⚠️  No schema found for: ${slug}`);
            schema = undefined;
          }

          blogs.push({
            slug,
            frontmatter: frontmatter,
            content: rawMdx, // Store raw MDX for now
            schema // ✅ Include schema data
          });
        } catch (error) {
          console.error(`Error processing blog ${file}:`, error);
        }
      }
    }
  } catch (error) {
    console.error("Error reading blogs directory:", error);
  }

  return blogs;
}

async function generateContent() {
  const [docs, blogs] = await Promise.all([
    generateDocsContent(),
    generateBlogsContent()
  ]);

  const generatedContent: GeneratedContent = {
    docs,
    blogs
  };

  const outputPath = path.join(process.cwd(), "src/lib/generated-content.json");
  await fs.writeFile(outputPath, JSON.stringify(generatedContent, null, 2));
}

// Run the generator
if (require.main === module) {
  generateContent().catch((error) => {
    console.error("❌ Content generation failed:", error);
    process.exit(1);
  });
}

export { generateContent };
