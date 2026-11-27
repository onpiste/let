import ReactMarkdown from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import remarkGfm from "remark-gfm";
import "highlight.js/styles/github.css"; // Light theme
import "highlight.js/styles/github-dark.css"; // Dark theme
import "./MarkdownRenderer.css";

interface MarkdownRendererProps {
  content: string;
  isDarkMode?: boolean;
  className?: string;
}

export default function MarkdownRenderer({
  content,
  isDarkMode = false,
  className = "",
}: MarkdownRendererProps) {
  return (
    <div className={`markdown-content ${isDarkMode ? "dark" : "light"} ${className}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeHighlight]}
        components={{
          // Custom styling for different elements
          h1: ({ children }) => (
            <h1 className={`text-xl font-bold mb-3 ${isDarkMode ? "text-white" : "text-gray-900"}`}>
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className={`text-lg  mb-2 ${isDarkMode ? "text-white" : "text-gray-900"}`}>
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className={`text-base  mb-2 ${isDarkMode ? "text-white" : "text-gray-900"}`}>
              {children}
            </h3>
          ),
          h4: ({ children }) => (
            <h4 className={`text-sm  mb-1 ${isDarkMode ? "text-white" : "text-gray-900"}`}>
              {children}
            </h4>
          ),
          p: ({ children }) => (
            <p className={`mb-2 ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}>{children}</p>
          ),
          ul: ({ children }) => (
            <ul
              className={`list-disc mb-2 space-y-1 ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}
            >
              {children}
            </ul>
          ),
          ol: ({ children }) => (
            <ol
              className={`list-decimal mb-2 space-y-1 ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}
            >
              {children}
            </ol>
          ),
          li: ({ children }) => (
            <li className={isDarkMode ? "text-gray-300" : "text-gray-700"}>{children}</li>
          ),
          blockquote: ({ children }) => (
            <blockquote
              className={`border-l-4 pl-4 my-2 ${isDarkMode ? "border-gray-600 text-gray-400" : "border-gray-300 text-gray-600"}`}
            >
              {children}
            </blockquote>
          ),
          code: ({ children, className }) => {
            const isInline = !className;
            if (isInline) {
              return (
                <code
                  className={`px-1 py-0.5 rounded text-sm font-mono ${
                    isDarkMode ? "bg-gray-700 text-gray-200" : "bg-gray-100 text-gray-800"
                  }`}
                >
                  {children}
                </code>
              );
            }
            return <code className={className}>{children}</code>;
          },
          pre: ({ children }) => (
            <pre
              className={`overflow-x-auto rounded-md p-3 my-2 ${
                isDarkMode
                  ? "bg-gray-800 border border-gray-700"
                  : "bg-gray-100 border border-gray-200"
              }`}
            >
              {children}
            </pre>
          ),
          a: ({ children, href }) => (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className={`underline hover:no-underline ${
                isDarkMode
                  ? "text-blue-400 hover:text-blue-300"
                  : "text-blue-600 hover:text-blue-800"
              }`}
            >
              {children}
            </a>
          ),
          strong: ({ children }) => (
            <strong className={` ${isDarkMode ? "text-white" : "text-gray-900"}`}>
              {children}
            </strong>
          ),
          em: ({ children }) => (
            <em className={`italic ${isDarkMode ? "text-gray-200" : "text-gray-600"}`}>
              {children}
            </em>
          ),
          table: ({ children }) => (
            <div className="overflow-x-auto my-2">
              <table
                className={`min-w-full border-collapse ${
                  isDarkMode ? "border-gray-600" : "border-gray-300"
                }`}
              >
                {children}
              </table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className={isDarkMode ? "bg-gray-800" : "bg-gray-50"}>{children}</thead>
          ),
          tbody: ({ children }) => (
            <tbody className={isDarkMode ? "bg-gray-900" : "bg-white"}>{children}</tbody>
          ),
          tr: ({ children }) => (
            <tr className={`border-b ${isDarkMode ? "border-gray-700" : "border-gray-200"}`}>
              {children}
            </tr>
          ),
          th: ({ children }) => (
            <th
              className={`px-3 py-2 text-left  ${isDarkMode ? "text-gray-200" : "text-gray-900"}`}
            >
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className={`px-3 py-2 ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}>
              {children}
            </td>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
