import matter from "gray-matter";
import * as prod from "react/jsx-runtime";
import rehypeAutolinkHeadings from "rehype-autolink-headings";
import rehypeCodeTitles from "rehype-code-titles";
import rehypePrism from "rehype-prism-plus";
import rehypeRaw from "rehype-raw";
import rehypeReact from "rehype-react";
import rehypeSlug from "rehype-slug";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { unified } from "unified";
import { visit } from "unist-util-visit";
import Image from "@/components/markdown/image";
import Link from "@/components/markdown/link";
import Note from "@/components/markdown/note";
import Pre from "@/components/markdown/pre";
import { Stepper, StepperItem } from "@/components/markdown/stepper";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const production = { Fragment: prod.Fragment, jsx: prod.jsx, jsxs: prod.jsxs };

// Custom component mapping - consistent with original MDX version
const components = {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  pre: Pre,
  Note,
  Stepper,
  StepperItem,
  img: Image,
  a: Link,
};

// Preprocessing plugin - for code copy functionality
const preProcess = () => (tree: any) => {
  visit(tree, (node) => {
    if (node?.type === "element" && node?.tagName === "pre") {
      const [codeEl] = node.children;
      if (codeEl.tagName !== "code") {
        return;
      }
      node.raw = codeEl.children?.[0].value;
    }
  });
};

// Postprocessing plugin - pass raw property to pre elements
const postProcess = () => (tree: any) => {
  visit(tree, "element", (node) => {
    if (node?.type === "element" && node?.tagName === "pre") {
      node.properties.raw = node.raw;
    }
  });
};

/**
 * Parse plain Markdown files, retain all existing styles and functionality
 * This function replaces the original compileMDX, using the unified ecosystem
 *
 * @param rawMarkdown - Raw Markdown string (including frontmatter)
 * @returns Contains frontmatter and rendered React element
 */
export async function parseMarkdown<Frontmatter>(rawMarkdown: string) {
  // Use gray-matter to extract frontmatter
  const { data: frontmatter, content } = matter(rawMarkdown);

  // Use unified to process Markdown
  const file = await unified()
    .use(remarkParse) // Parse Markdown
    .use(remarkGfm) // GitHub Flavored Markdown support
    .use(remarkRehype, { allowDangerousHtml: true }) // Convert to HTML AST
    .use(rehypeRaw) // Parse raw HTML (e.g. iframes) into proper hast nodes
    .use(preProcess) // Custom preprocessing (code copy)
    .use(rehypeCodeTitles) // Code title support
    .use(rehypePrism) // Code syntax highlighting
    .use(rehypeSlug) // Add ID to headings
    .use(rehypeAutolinkHeadings) // Heading autolink
    .use(postProcess) // Custom postprocessing
    .use(rehypeReact, {
      ...production,
      components,
    } as any) // Convert to React element
    .process(content);

  return {
    frontmatter: frontmatter as Frontmatter,
    content: file.result as React.ReactElement,
  };
}
