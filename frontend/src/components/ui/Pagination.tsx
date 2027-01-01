import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "./Button";

const DEFAULT_PAGE_SIZE_OPTIONS = [10, 20, 50, 100];

interface PaginationProps {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  /** Omit to hide the "Rows per page" selector entirely (a page that hasn't wired up variable page sizes yet). */
  onPageSizeChange?: (pageSize: number) => void;
  /** Defaults to [10, 20, 50, 100]; pass a custom list if a screen's data set calls for different steps. */
  pageSizeOptions?: number[];
}

/**
 * The one pagination component every list screen uses (dev-standards
 * "Read this first" #2 — built before the second listing page exists, not
 * reinvented per page). Props mirror the backend's PaginatedResult shape
 * (backend/src/utils/pagination.ts) so a list page can spread the API
 * response straight in.
 *
 * Includes a "Go to page" jump control alongside Previous/Next — typing a
 * number and pressing Enter (or "Go") jumps straight there, clamped to
 * [1, totalPages] — and, when the page passes `onPageSizeChange`, a "Rows
 * per page" dropdown (10/20/50/100 by default). Being on the one shared
 * component, every paginated admin (and portal) screen that wires up
 * `onPageSizeChange` gets both for free.
 */
export function Pagination({
  page,
  pageSize,
  total,
  totalPages,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = DEFAULT_PAGE_SIZE_OPTIONS,
}: PaginationProps) {
  const [goTo, setGoTo] = useState("");
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total);

  const submitGoTo = () => {
    const parsed = Number(goTo);
    if (!goTo || !Number.isFinite(parsed)) return;
    const target = Math.min(Math.max(Math.trunc(parsed), 1), totalPages);
    setGoTo("");
    if (target !== page) onPageChange(target);
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-dark-200 px-4 py-3 dark:border-dark-700">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm text-dark-500 dark:text-dark-400">
          Showing <span className="font-medium text-dark-900 dark:text-dark-100">{start}</span>–
          <span className="font-medium text-dark-900 dark:text-dark-100">{end}</span> of{" "}
          <span className="font-medium text-dark-900 dark:text-dark-100">{total}</span>
        </p>
        {onPageSizeChange && (
          <label className="flex items-center gap-1.5 text-sm text-dark-500 dark:text-dark-400">
            <span className="whitespace-nowrap">Rows per page</span>
            <select
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              aria-label="Rows per page"
              className="rounded-md border border-dark-300 bg-white px-2 py-1 text-sm dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
            >
              {pageSizeOptions.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => onPageChange(page - 1)}
          disabledReason={page <= 1 ? "Already on the first page" : undefined}
        >
          <ChevronLeft className="size-4" /> Previous
        </Button>
        <span className="text-sm text-dark-500 dark:text-dark-400">
          Page {page} of {totalPages}
        </span>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => onPageChange(page + 1)}
          disabledReason={page >= totalPages ? "Already on the last page" : undefined}
        >
          Next <ChevronRight className="size-4" />
        </Button>
        {totalPages > 1 && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitGoTo();
            }}
            className="ml-1 flex items-center gap-1.5"
          >
            <label htmlFor="pagination-go-to-page" className="whitespace-nowrap text-sm text-dark-500 dark:text-dark-400">
              Go to page
            </label>
            <input
              id="pagination-go-to-page"
              type="number"
              min={1}
              max={totalPages}
              value={goTo}
              onChange={(e) => setGoTo(e.target.value)}
              placeholder={String(page)}
              aria-label={`Go to page, 1 to ${totalPages}`}
              className="w-16 rounded-md border border-dark-300 bg-white px-2 py-1 text-sm dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
            />
            <Button type="submit" variant="secondary" size="sm" disabledReason={!goTo ? "Enter a page number" : undefined}>
              Go
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
