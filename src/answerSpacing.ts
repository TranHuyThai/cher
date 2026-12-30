import type { Paragraph, Root, List, ListItem, Blockquote } from "mdast";

// Markdown discards empty lines between blocks but retains their source positions.
// Add space to the preview tree only, leaving code and math nodes intact.
function blankLines(count: number): Paragraph {
  return {
    type: "paragraph",
    children: [],
    data: {
      hName: "div",
      hProperties: {
        ariaHidden: "true",
        style: `height: ${count}lh`,
      },
    },
  };
}

function spaceBlocks(parent: Root | List | ListItem | Blockquote) {
  let nextLine = parent.position?.start.line ?? 1;
  // Walk the original children, skipping any spacers inserted along the way.
  for (let i = 0; i < parent.children.length; i++) {
    const block = parent.children[i];
    if (!block.position) continue;
    const gap = block.position.start.line - nextLine;
    if (gap > 0) {
      if (parent.type === "list") {
        // Keep list items as direct children so numbering stays intact.
        block.data ??= {};
        block.data.hProperties = { style: `margin-top: ${gap}lh` };
      } else {
        parent.children.splice(i++, 0, blankLines(gap));
      }
    }
    if (
      block.type === "list" ||
      block.type === "listItem" ||
      block.type === "blockquote"
    ) {
      spaceBlocks(block);
    }
    nextLine = block.position.end.line + 1;
  }
  if (parent.type === "root" && parent.position) {
    // The line after a final newline is also a writable line in the editor.
    const trailing = parent.position.end.line - nextLine + 1;
    if (trailing > 0) parent.children.push(blankLines(trailing));
  }
}

export function answerSpacing() {
  return (tree: Root) => spaceBlocks(tree);
}
