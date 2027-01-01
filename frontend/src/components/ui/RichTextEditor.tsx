import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { Bold, Italic, Link2, List, ListOrdered, Underline as UnderlineIcon } from "lucide-react";
import clsx from "clsx";

export interface RichTextEditorHandle {
  /** Current sanitizable HTML — the caller sends this to the backend, which re-sanitizes it (utils/sanitizeComment.ts) before storing it either way. */
  getHtml: () => string;
  /** True once every tag has been stripped down to nothing but whitespace — used to gate the Post/Save button instead of checking `getHtml()` against `""`. */
  isEmpty: () => boolean;
  clear: () => void;
  focus: () => void;
}

interface RichTextEditorProps {
  defaultValue?: string;
  placeholder?: string;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
  /** Fires whenever the emptiness of the editor changes — lets a caller drive a Button's `disabledReason` (dev-standards pattern) without re-rendering this uncontrolled editor on every keystroke. */
  onEmptyChange?: (empty: boolean) => void;
}

/**
 * Round-2 gap-fix (Tier 4 #9 "Rich text") — a lightweight `contentEditable`
 * + `document.execCommand` toolbar, deliberately not a heavy editor
 * dependency (the sprint plan calls for "no new heavy editor library").
 *
 * Uncontrolled by design: a `contentEditable` div fights a React-controlled
 * `value` prop (the caret jumps to the end on every keystroke once React
 * re-renders the same content back in), so this exposes an imperative
 * handle instead of `value`/`onChange` — the same shape a plain
 * `<input type="file">` uses. Callers read `getHtml()` when the user clicks
 * Post/Save and call `clear()` afterward (see TicketDetailsPage.tsx /
 * TicketDetailPage.tsx).
 *
 * The HTML this produces is never trusted as-is on the way back to the
 * server: the backend re-sanitizes on every create/edit against the same
 * allow-list this toolbar can produce (bold/italic/underline, bullet/
 * numbered lists, paragraphs/line breaks, a plain link) — see
 * utils/sanitizeComment.ts.
 */
export const RichTextEditor = forwardRef<RichTextEditorHandle, RichTextEditorProps>(
  ({ defaultValue = "", placeholder, disabled, ariaLabel, className, onEmptyChange }, ref) => {
    const editorRef = useRef<HTMLDivElement>(null);
    const [isEmpty, setIsEmpty] = useState(() => !defaultValue || !stripTags(defaultValue).trim());

    const updateEmptyState = () => {
      const html = editorRef.current?.innerHTML ?? "";
      const next = !stripTags(html).trim();
      setIsEmpty((prev) => {
        if (prev !== next) onEmptyChange?.(next);
        return next;
      });
    };

    useImperativeHandle(ref, () => ({
      getHtml: () => editorRef.current?.innerHTML ?? "",
      isEmpty: () => !stripTags(editorRef.current?.innerHTML ?? "").trim(),
      clear: () => {
        if (editorRef.current) editorRef.current.innerHTML = "";
        setIsEmpty(true);
        onEmptyChange?.(true);
      },
      focus: () => editorRef.current?.focus(),
    }));

    const exec = (command: string, value?: string) => {
      if (disabled) return;
      editorRef.current?.focus();
      document.execCommand(command, false, value);
      updateEmptyState();
    };

    const insertLink = () => {
      if (disabled) return;
      const url = window.prompt("Link URL (https://…)");
      if (!url) return;
      exec("createLink", url);
    };

    const toolbarButtonClass =
      "flex size-7 items-center justify-center rounded text-dark-500 hover:bg-dark-100 hover:text-dark-900 disabled:pointer-events-none disabled:opacity-40 dark:text-dark-400 dark:hover:bg-dark-700 dark:hover:text-dark-50";

    return (
      <div
        className={clsx(
          "rounded-md border border-dark-300 bg-white shadow-sm focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-500 dark:border-dark-600 dark:bg-dark-800",
          disabled && "opacity-60",
          className,
        )}
      >
        <div className="flex items-center gap-0.5 border-b border-dark-200 px-1.5 py-1 dark:border-dark-700">
          <button type="button" disabled={disabled} className={toolbarButtonClass} title="Bold" onMouseDown={(e) => e.preventDefault()} onClick={() => exec("bold")}>
            <Bold className="size-4" />
          </button>
          <button type="button" disabled={disabled} className={toolbarButtonClass} title="Italic" onMouseDown={(e) => e.preventDefault()} onClick={() => exec("italic")}>
            <Italic className="size-4" />
          </button>
          <button
            type="button"
            disabled={disabled}
            className={toolbarButtonClass}
            title="Underline"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec("underline")}
          >
            <UnderlineIcon className="size-4" />
          </button>
          <span className="mx-1 h-4 w-px bg-dark-200 dark:bg-dark-700" aria-hidden />
          <button
            type="button"
            disabled={disabled}
            className={toolbarButtonClass}
            title="Bulleted list"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec("insertUnorderedList")}
          >
            <List className="size-4" />
          </button>
          <button
            type="button"
            disabled={disabled}
            className={toolbarButtonClass}
            title="Numbered list"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec("insertOrderedList")}
          >
            <ListOrdered className="size-4" />
          </button>
          <span className="mx-1 h-4 w-px bg-dark-200 dark:bg-dark-700" aria-hidden />
          <button type="button" disabled={disabled} className={toolbarButtonClass} title="Insert link" onMouseDown={(e) => e.preventDefault()} onClick={insertLink}>
            <Link2 className="size-4" />
          </button>
        </div>
        <div
          ref={editorRef}
          contentEditable={!disabled}
          suppressContentEditableWarning
          data-placeholder={placeholder}
          data-empty={isEmpty || undefined}
          aria-label={ariaLabel}
          onInput={updateEmptyState}
          onBlur={updateEmptyState}
          className="rich-text-content max-h-64 min-h-[84px] overflow-y-auto px-3 py-2 text-sm text-dark-900 focus:outline-none dark:text-dark-50"
          // eslint-disable-next-line react/no-danger -- initial content only; the editor becomes uncontrolled the moment the user types (see the doc comment above), and whatever is later sent back is re-sanitized server-side regardless of what this renders.
          dangerouslySetInnerHTML={{ __html: defaultValue }}
        />
      </div>
    );
  },
);
RichTextEditor.displayName = "RichTextEditor";

function stripTags(html: string): string {
  return html.replace(/<[^>]*>/g, "");
}
