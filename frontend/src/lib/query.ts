import { QueryClient } from "@tanstack/react-query";

import { isApiError } from "@/lib/api";

/** Spread into useQuery for data that fills a form: don't refetch (and overwrite typing) on focus. */
export const formQueryOptions = {
  refetchOnWindowFocus: false,
  refetchOnReconnect: false,
  staleTime: Infinity,
} as const;

export function makeQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        // One retry, and never for 4xx: a 403/404/409 won't fix itself.
        retry: (failureCount, error) => failureCount < 1 && !(isApiError(error) && error.status < 500),
      },
      mutations: { retry: 0 },
    },
  });
}
