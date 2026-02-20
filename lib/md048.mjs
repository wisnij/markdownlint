// @ts-check

import { addError } from "../helpers/helpers.cjs";
import { getDescendantsByType } from "../helpers/micromark-helpers.cjs";
import { filterByTypesCached } from "./cache.mjs";

/**
 * Return the string representation of a fence markup character.
 *
 * @param {string} markup Fence string.
 * @returns {"tilde" | "backtick"} String representation.
 */
function fencedCodeBlockStyleFor(markup) {
  switch (markup[0]) {
    case "~":
      return "tilde";
    default:
      return "backtick";
  }
};

/**
 * Return a new fence sequence at least as long as its current length, and long
 * enough to avoid being closed prematurely by content lines containing the
 * target character.
 *
 * @param {string} fenceChar The target fence character ("~" or "`").
 * @param {string[]} contentLines Lines between the opening and closing fences.
 * @param {number} currentLength The current fence sequence length.
 * @returns {string} The new fence.
 */
function safeLengthFence(fenceChar, contentLines, currentLength) {
  const closingFenceRegexp = new RegExp(`^ {0,3}(${fenceChar}+)\\s*$`);
  let minSafeLength = currentLength;
  for (const line of contentLines) {
    const match = closingFenceRegexp.exec(line);
    if (match !== null) {
      const matchedChars = match[1];
      minSafeLength = Math.max(minSafeLength, matchedChars.length + 1);
    }
  }
  return fenceChar.repeat(minSafeLength);
}

/** @type {import("markdownlint").Rule} */
export default {
  "names": [ "MD048", "code-fence-style" ],
  "description": "Code fence style",
  "tags": [ "code" ],
  "parser": "micromark",
  "function": function MD048(params, onError) {
    const style = String(params.config.style || "consistent");
    let expectedStyle = style;
    const codeFenceds = filterByTypesCached([ "codeFenced" ]);
    for (const codeFenced of codeFenceds) {
      const codeFencedFenceSequences =
        getDescendantsByType(codeFenced, [ "codeFencedFence", "codeFencedFenceSequence" ]);
      const openingSequence = codeFencedFenceSequences[0];
      const { "startColumn": openColumn, "startLine": openLine, "text": openText } = openingSequence;
      if (expectedStyle === "consistent") {
        expectedStyle = fencedCodeBlockStyleFor(openText);
      }
      const actualStyle = fencedCodeBlockStyleFor(openText);
      if (actualStyle !== expectedStyle) {
        const closingSequence = codeFencedFenceSequences[1];
        const { "startColumn": closeColumn, "startLine": closeLine, "text": closeText } = closingSequence;
        const contentLines = params.lines.slice(openLine, closeLine - 1);
        const fenceChar = expectedStyle === "tilde" ? "~" : "`";
        const newOpenFence = safeLengthFence(fenceChar, contentLines, openText.length);
        const newCloseFence = safeLengthFence(fenceChar, contentLines, closeText.length);
        // When the opening fence is at column 1 and lacks a preceding blank
        // line, MD031 might also need to fix the same line, which would collide
        // with this fix.  Not really sure what to do about this case yet :/
        const md031Enabled = true;
        const prevLine = params.lines[openLine - 2];
        const needsBlankBefore =
          openColumn === 1 &&
          prevLine !== undefined &&
          /\S/u.test(prevLine);
        const openInsertText = (needsBlankBefore && md031Enabled ? "\n" : "") + newOpenFence;

        addError(
          onError,
          openLine,
          undefined,
          undefined,
          undefined,
          {
            "editColumn": openColumn,
            "deleteCount": openText.length,
            "insertText": openInsertText
          }
        );
        addError(
          onError,
          closeLine,
          undefined,
          undefined,
          undefined,
          {
            "editColumn": closeColumn,
            "deleteCount": closeText.length,
            "insertText": newCloseFence
          }
        );
      }
    }
  }
};
