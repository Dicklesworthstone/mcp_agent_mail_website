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
    <div role="status" aria-live="polite" aria-label="Loading the document reader" className="fig">
      <div className="space-y-2 border-b border-[var(--line)] px-[var(--inset)] py-[1.05rem]">
        <p className="micro">Reader</p>
        <div className="h-4 w-80 max-w-full rounded-full bg-white/[0.04]" />
      </div>
      <div className="grid min-h-[560px] lg:h-[78vh] lg:min-h-[640px] lg:grid-cols-[18rem_minmax(0,1fr)] xl:grid-cols-[21rem_minmax(0,1fr)]">
        <div className="space-y-3 p-4 lg:border-r lg:border-[var(--line)] lg:bg-black/[0.16] lg:p-[1.1rem]">
          <div className="h-10 rounded-[0.8rem] bg-white/[0.04]" />
          <div className="h-[4.5rem] rounded-[0.85rem] bg-white/[0.025]" />
          <div className="h-14 rounded-[0.7rem] bg-white/[0.03]" />
          <div className="h-14 rounded-[0.7rem] bg-white/[0.03]" />
          <div className="h-14 rounded-[0.7rem] bg-white/[0.03]" />
        </div>
        <div className="hidden space-y-4 p-8 lg:block">
          <div className="h-3 w-40 rounded-full bg-white/[0.04]" />
          <div className="h-9 w-2/3 rounded-xl bg-white/[0.04]" />
          <div className="h-4 w-full rounded-full bg-white/[0.03]" />
          <div className="h-4 w-11/12 rounded-full bg-white/[0.03]" />
          <div className="h-16 w-full rounded-[0.95rem] bg-white/[0.025]" />
        </div>
      </div>
    </div>
  );
}
