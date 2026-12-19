import { Fragment } from "react";

/**
 * Words fly in one after another, then a sheen keeps running across them.
 * Whole words move, never single letters, so Arabic keeps its joined shapes.
 */
export default function AnimatedWords({
  words,
  className = "",
  delay = 0,
}: {
  words: string[];
  className?: string;
  delay?: number;
}) {
  return (
    <span className={`words ${className}`}>
      {words.map((word, i) => (
        <Fragment key={`${word}-${i}`}>
          {i > 0 && " "}
          <span className="word" style={{ "--i": i, "--d": `${delay}ms` } as React.CSSProperties}>
            {word}
          </span>
        </Fragment>
      ))}
    </span>
  );
}

export const split = (text: string) => text.split(/\s+/).filter(Boolean);
