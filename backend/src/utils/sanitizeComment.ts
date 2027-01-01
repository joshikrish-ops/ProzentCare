import sanitizeHtml from "sanitize-html";

/**
 * Round-2 gap-fix (Tier 4 #9 "Rich text") — the one place ticket-comment
 * HTML is ever trusted. Comments/internal notes are authored with a small
 * `contentEditable` toolbar (frontend `RichTextEditor.tsx`) rather than a
 * heavy WYSIWYG dependency, so the server side needs no equivalent library
 * complexity either — a tight allow-list is enough to make the stored HTML
 * safe to render with `dangerouslySetInnerHTML` on both portals.
 *
 * Deliberately narrow: only the formatting the toolbar itself can produce
 * (bold/italic/underline, ordered/unordered lists, paragraphs/line breaks,
 * and a plain link) survives. No `style`, `class`, `id`, `on*` handlers,
 * `img`, `script`, `iframe`, or anything else — every existing plain-text
 * comment from before this sprint (no HTML at all) passes through
 * unchanged, since sanitize-html only strips what isn't allowed rather
 * than requiring well-formed input.
 */
const ALLOWED_TAGS = ["b", "strong", "i", "em", "u", "p", "br", "ul", "ol", "li", "a"];

export function sanitizeCommentHtml(input: string): string {
  return sanitizeHtml(input, {
    allowedTags: ALLOWED_TAGS,
    allowedAttributes: {
      a: ["href"],
    },
    // Force every surviving link to open safely in a new tab regardless of
    // what the author's browser produced — never trust `target`/`rel` from
    // the client.
    transformTags: {
      a: sanitizeHtml.simpleTransform("a", { target: "_blank", rel: "noopener noreferrer" }),
    },
    allowedSchemes: ["http", "https", "mailto"],
    disallowedTagsMode: "discard",
  }).trim();
}

/**
 * Round-2 gap-fix (Tier 4 #9 "Rich text") — plain-text rendering of an
 * already-sanitized comment, for contexts that can't render HTML: an
 * in-app notification row and an email preview (notification.service.ts's
 * `onCommentAdded`). Strips every tag rather than escaping it, so a comment
 * like "<p>Please <b>retest</b> this</p>" previews as "Please retest this"
 * instead of literal markup.
 */
export function stripCommentHtml(input: string): string {
  return sanitizeHtml(input, { allowedTags: [], allowedAttributes: {} })
    .replace(/\s+/g, " ")
    .trim();
}
