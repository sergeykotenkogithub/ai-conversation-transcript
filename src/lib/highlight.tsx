import type { ReactNode } from "react";

const FACT_PATTERN = /(\+?\d+(?:[.,]\d+)?%)/g;

export function highlightFacts(text: string): ReactNode[] {
  return text.split(FACT_PATTERN).map((part, index) => {
    if (/^\+?\d+(?:[.,]\d+)?%$/.test(part)) {
      return (
        <mark key={`${part}-${index}`} className="fact-badge">
          {part}
        </mark>
      );
    }

    return <span key={`${part}-${index}`}>{part}</span>;
  });
}
