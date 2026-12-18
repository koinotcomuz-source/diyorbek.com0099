import React from "react";

interface MarkdownRendererProps {
  content: string;
}

function renderInline(text: string): React.ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith("**") && token.endsWith("**") && token.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-50">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith("`") && token.endsWith("`") && token.length > 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded bg-slate-800/90 text-cyan-300 font-mono text-[12.5px]"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{token}</React.Fragment>;
  });
}

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({ content }) => {
  const lines = content.split("\n");
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];
  let listOrdered = false;

  const flushList = (keyPrefix: string) => {
    if (listItems.length === 0) return;
    if (listOrdered) {
      blocks.push(
        <ol key={`${keyPrefix}-ol`} className="list-decimal pl-5 space-y-1.5 text-slate-200 my-2">
          {listItems.map((item, i) => (
            <li key={i} className="leading-relaxed">
              {renderInline(item)}
            </li>
          ))}
        </ol>
      );
    } else {
      blocks.push(
        <ul key={`${keyPrefix}-ul`} className="list-disc pl-5 space-y-1.5 text-slate-200 my-2">
          {listItems.map((item, i) => (
            <li key={i} className="leading-relaxed">
              {renderInline(item)}
            </li>
          ))}
        </ul>
      );
    }
    listItems = [];
  };

  lines.forEach((rawLine, index) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(`empty-${index}`);
      return;
    }

    if (line.startsWith("### ")) {
      flushList(`h3-${index}`);
      blocks.push(
        <h4 key={index} className="text-sm font-semibold text-cyan-300 mt-3 mb-1 font-display">
          {renderInline(line.slice(4))}
        </h4>
      );
      return;
    }

    if (line.startsWith("## ") || line.startsWith("# ")) {
      flushList(`h2-${index}`);
      const clean = line.replace(/^#{1,2}\s+/, "");
      blocks.push(
        <h3 key={index} className="text-[15px] font-semibold text-slate-50 mt-3 mb-1.5 font-display">
          {renderInline(clean)}
        </h3>
      );
      return;
    }

    const bulletMatch = line.match(/^[-*•]\s+(.+)$/);
    if (bulletMatch) {
      if (listItems.length > 0 && listOrdered) flushList(`switch-${index}`);
      listOrdered = false;
      listItems.push(bulletMatch[1]);
      return;
    }

    const numMatch = line.match(/^\d+[.)]\s+(.+)$/);
    if (numMatch) {
      if (listItems.length > 0 && !listOrdered) flushList(`switch-${index}`);
      listOrdered = true;
      listItems.push(numMatch[1]);
      return;
    }

    flushList(`p-${index}`);
    blocks.push(
      <p key={index} className="text-slate-200 leading-relaxed my-1.5">
        {renderInline(line)}
      </p>
    );
  });

  flushList("end");

  return <div className="text-[14px] space-y-1">{blocks}</div>;
};
