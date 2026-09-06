import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "./Button";

interface PaginationProps {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}

/**
 * The one pagination component every list screen uses (dev-standards
 * "Read this first" #2 — built before the second listing page exists, not
 * reinvented per page). Props mirror the backend's PaginatedResult shape
 * (backend/src/utils/pagination.ts) so a list page can spread the API
 * response straight in.
 */
export function Pagination({ page, pageSize, total, totalPages, onPageChange }: PaginationProps) {
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total);

  return (
    <div className="flex items-center justify-between border-t border-dark-200 px-4 py-3 dark:border-dark-700">
      <p className="text-sm text-dark-500 dark:text-dark-400">
        Showing <span className="font-medium text-dark-900 dark:text-dark-100">{start}</span>–
        <span className="font-medium text-dark-900 dark:text-dark-100">{end}</span> of{" "}
        <span className="font-medium text-dark-900 dark:text-dark-100">{total}</span>
      </p>
      <div className="flex items-center gap-2">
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
      </div>
    </div>
  );
}
