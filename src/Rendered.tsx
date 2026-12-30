import breaks from "remark-breaks";
import { answerSpacing } from "./answerSpacing";
import Markdown from "react-markdown";
import math from "remark-math";
import katex from "rehype-katex";
export function Rendered({
  source,
  answer = false,
}: {
  source: string;
  answer?: boolean;
}) {
  return (
    <Markdown
      skipHtml
      remarkPlugins={answer ? [math, breaks, answerSpacing] : [math]}
      rehypePlugins={[katex]}
      components={{
        img: ({ alt }) => <span>{alt}</span>,
        a: ({ children }) => <span>{children}</span>,
      }}
    >
      {source}
    </Markdown>
  );
}
