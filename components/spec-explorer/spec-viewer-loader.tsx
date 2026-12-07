"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const SpecViewer = dynamic(() => import("@/components/spec-explorer/spec-viewer"), {
  ssr: false,
  loading: () => <SpecViewerSkeleton />,
});

/**
 * The reader, loaded on the client only. It caches each fetched document in React Query, so it
 * brings its own client: no other page needs one.
 */
export default function SpecViewerLoader() {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: Infinity, gcTime: Infinity, retry: 1, refetchOnWindowFocus: false },
        },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      <SpecViewer />
    </QueryClientProvider>
  );
}

/** Holds the reader's place while its code loads, at its size, so nothing shifts. */
function SpecViewerSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading the document reader"
      className="min-h-[640px] rounded-[1.4rem] border border-[var(--line-2)] bg-[rgb(7_11_20/0.86)] p-6"
    >
      <div className="grid gap-6 lg:grid-cols-[340px_minmax(0,1fr)]">
        <div className="space-y-3">
          <div className="h-10 rounded-xl bg-white/[0.04]" />
          <div className="h-14 rounded-xl bg-white/[0.03]" />
          <div className="h-14 rounded-xl bg-white/[0.03]" />
          <div className="h-14 rounded-xl bg-white/[0.03]" />
        </div>
        <div className="space-y-4">
          <div className="h-9 w-2/3 rounded-xl bg-white/[0.04]" />
          <div className="h-4 w-full rounded-full bg-white/[0.03]" />
          <div className="h-4 w-11/12 rounded-full bg-white/[0.03]" />
          <div className="h-4 w-5/6 rounded-full bg-white/[0.03]" />
        </div>
      </div>
    </div>
  );
}
