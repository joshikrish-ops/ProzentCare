import { useEffect, useState } from "react";
import { useToast } from "../components/ui/Toast";
import { getApiErrorMessage } from "../services/api";
import type { PaginatedResult } from "../types/user";

interface ListParams {
  page: number;
  pageSize: number;
  sortBy?: string;
  sortDir?: "ASC" | "DESC";
  search?: string;
}

interface CrudService<TDto> {
  list: (params: ListParams) => Promise<PaginatedResult<TDto>>;
}

/**
 * The load/paginate/search state every Configuration tab needs (dev-
 * standards "Read this first" #2 — shared, not reinvented per tab). Each
 * tab still owns its own create/update/delete calls and modal markup,
 * since those genuinely differ per resource (see config.service.ts /
 * ConfigurationPage.tsx) — this hook only covers the part that doesn't.
 */
export function useReferenceDataCrud<TDto>(service: CrudService<TDto>, initialPageSize = 10, notFoundMessage = "Failed to load") {
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSizeState] = useState(initialPageSize);
  const [search, setSearch] = useState("");
  const [result, setResult] = useState<PaginatedResult<TDto> | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const data = await service.list({ page, pageSize, sortBy: "createdAt", sortDir: "DESC", search: search || undefined });
      setResult(data);
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, notFoundMessage));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, pageSize, search]);

  /** Changing the page size jumps back to page 1 — the current page number may no longer exist under the new size. */
  const setPageSize = (size: number) => {
    setPage(1);
    setPageSizeState(size);
  };

  return { page, setPage, pageSize, setPageSize, search, setSearch, result, loading, reload: load, toast };
}
