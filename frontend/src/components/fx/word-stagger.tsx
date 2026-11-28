/**
 * WordStagger: a heading whose words rise into place one after another.
 * Original code for this project (pattern: the word-by-word reveal common to Magic UI / Skiper UI
 * text effects). Pure CSS keyframes, so it starts before hydration and never delays the largest
 * contentful paint waiting for JavaScript; reduced motion shows the text at once (globals.css rule).
 */
import { Fragment, type ElementType } from "react";

import { cn } from "@/lib/utils";

export interface WordStaggerProps {
  text: string;
  as?: ElementType;
  id?: string;
  className?: string;
  /** Words (exact match, punctuation included) to set in italic. */
  italic?: string[];
  /** Seconds before the first word. */
  delay?: number;
  /** Seconds between words. */
  stagger?: number;
}

export function WordStagger({
  text,
  as: Tag = "h1",
  id,
  className,
  italic = [],
  delay = 0.05,
  stagger = 0.08,
}: WordStaggerProps) {
  const words = text.split(" ");
  return (
    <Tag id={id} className={className}>
      {words.map((word, i) => (
        <Fragment key={`${word}-${i}`}>
          <span
            className={cn("inline-block animate-word-in", italic.includes(word) && "italic")}
            style={{ animationDelay: `${delay + i * stagger}s` }}
          >
            {word}
          </span>
          {i < words.length - 1 ? " " : null}
        </Fragment>
      ))}
    </Tag>
  );
}
