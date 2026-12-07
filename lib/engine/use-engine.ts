"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import { call, getServerStats, getStats, subscribeStats, warmEngine, type Reply } from "./client";

/**
 * A request's progress. `answers` is the request (as JSON) that `reply` or `last` answered, which
 * after an edit is not the request on screen: `fresh` tells the two apart.
 */
export type EngineState<T> =
  | { status: "idle" }
  | { status: "loading"; last?: T & Reply; answers?: string }
  | { status: "ready"; reply: T & Reply; answers: string }
  | { status: "error"; error: string; last?: T & Reply; answers?: string };

/**
 * Runs `op` with `request` whenever the request changes (compared as JSON), once `enabled`. Only
 * the latest request's reply is kept, so a slider dragged faster than the engine answers settles on
 * the last position. While a call is out, the previous reply stays available as `last`. A null
 * request (or `enabled` false) puts the state back to idle, dropping any error it had.
 */
export function useEngine<T = Record<string, unknown>>(
  op: string,
  request: Record<string, unknown> | null,
  enabled = true,
): EngineState<T> {
  const [state, setState] = useState<EngineState<T>>({ status: "idle" });
  const key = request && enabled ? JSON.stringify(request) : null;
  const seq = useRef(0);
  const last = useRef<{ reply: T & Reply; answers: string } | undefined>(undefined);
  useEffect(() => {
    const mine = ++seq.current;
    if (key === null) {
      last.current = undefined;
      queueMicrotask(() => {
        if (mine === seq.current) setState((s) => (s.status === "idle" ? s : { status: "idle" }));
      });
      return;
    }
    // Deferred so the state change is not made synchronously inside the effect.
    queueMicrotask(() => {
      if (mine === seq.current) setState({ status: "loading", last: last.current?.reply, answers: last.current?.answers });
    });
    void call(op, JSON.parse(key)).then((reply) => {
      if (mine !== seq.current) return;
      if (reply.ok) {
        last.current = { reply: reply as T & Reply, answers: key };
        setState({ status: "ready", reply: reply as T & Reply, answers: key });
      } else {
        setState({
          status: "error",
          error: reply.error ?? "The engine did not answer.",
          last: last.current?.reply,
          answers: last.current?.answers,
        });
      }
    });
  }, [op, key]);
  return state;
}

/**
 * The latest good reply, whether a newer call is still out or failed. Right for a picture that may
 * lag an edit by a moment; for words about the input on screen, use `fresh`.
 */
export function latest<T>(s: EngineState<T>): (T & Reply) | undefined {
  if (s.status === "ready") return s.reply;
  if (s.status === "loading" || s.status === "error") return s.last;
  return undefined;
}

/** The reply to exactly `request`, or undefined while that request is still out (or failed). */
export function fresh<T>(s: EngineState<T>, request: Record<string, unknown> | null): (T & Reply) | undefined {
  return s.status === "ready" && request !== null && s.answers === JSON.stringify(request) ? s.reply : undefined;
}

/**
 * True once `ref` comes within `margin` of the viewport; the engine starts downloading at that
 * moment, so a figure is usually answered by the time it is on screen.
 */
export function useNear(ref: RefObject<Element | null>, margin = "600px 0px"): boolean {
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || near) return;
    if (typeof IntersectionObserver === "undefined") {
      queueMicrotask(() => setNear(true));
      warmEngine();
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          warmEngine();
          setNear(true);
        }
      },
      { rootMargin: margin },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ref, margin, near]);
  return near;
}

/** What the engine has done on this page. */
export function useEngineStats() {
  return useSyncExternalStore(subscribeStats, getStats, getServerStats);
}
