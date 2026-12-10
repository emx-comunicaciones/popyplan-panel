import { Fragment, type ReactNode } from "react";

import { parseBlocks, parseInline, type MdBlock } from "@/lib/markdown/parse";

function Inline({ text }: { text: string }) {
  return (
    <>
      {parseInline(text).map((part, index) => {
        switch (part.type) {
          case "strong":
            return <strong key={index}>{part.text}</strong>;
          case "em":
            return <em key={index}>{part.text}</em>;
          case "code":
            return (
              <code key={index} className="rounded bg-border-light px-1 text-[0.92em]">
                {part.text}
              </code>
            );
          case "link":
            return (
              <a key={index} href={part.href} target="_blank" rel="noopener noreferrer" className="text-primary-700 underline">
                {part.text}
              </a>
            );
          default:
            return <Fragment key={index}>{part.text}</Fragment>;
        }
      })}
    </>
  );
}

const HEADING_CLASS = {
  1: "mt-4 text-lg font-semibold text-text-base",
  2: "mt-4 text-base font-semibold text-text-base",
  3: "mt-3 text-sm font-semibold text-text-base",
  4: "mt-3 text-sm font-medium text-text-secondary",
} as const;

function Block({ block }: { block: MdBlock }): ReactNode {
  switch (block.type) {
    case "heading": {
      const Tag = `h${block.level + 2}` as "h3" | "h4" | "h5" | "h6";
      return (
        <Tag className={HEADING_CLASS[block.level]}>
          <Inline text={block.text} />
        </Tag>
      );
    }
    case "paragraph":
      return (
        <p className="text-sm text-text-base">
          <Inline text={block.text} />
        </p>
      );
    case "list": {
      const Tag = block.ordered ? "ol" : "ul";
      return (
        <Tag className={`ml-5 flex flex-col gap-1 text-sm text-text-base ${block.ordered ? "list-decimal" : "list-disc"}`}>
          {block.items.map((item, index) => (
            <li key={index}>
              <Inline text={item} />
            </li>
          ))}
        </Tag>
      );
    }
    case "quote":
      return (
        <blockquote className="border-l-2 border-border pl-3 text-sm text-text-secondary">
          <Inline text={block.text} />
        </blockquote>
      );
    case "code":
      return <pre className="overflow-x-auto rounded bg-border-light p-2 text-xs">{block.text}</pre>;
    case "hr":
      return <hr className="border-border" />;
    case "table":
      return (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border text-text-secondary">
                {block.header.map((cell, index) => (
                  <th key={index} scope="col" className="px-2 py-1 font-semibold">
                    <Inline text={cell} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, rowIndex) => (
                <tr key={rowIndex} className="border-b border-border-light">
                  {row.map((cell, index) => (
                    <td key={index} className="px-2 py-1 text-text-base">
                      <Inline text={cell} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
  }
}

/**
 * Pinta Markdown como elementos React (sin `dangerouslySetInnerHTML`).
 * Los títulos bajan dos niveles (`#` → `h3`): van dentro de un diálogo con su `h2`.
 */
export function Markdown({ source, className = "" }: { source: string; className?: string }) {
  return (
    <div className={`flex flex-col gap-2 ${className}`}>
      {parseBlocks(source).map((block, index) => (
        <Block key={index} block={block} />
      ))}
    </div>
  );
}
