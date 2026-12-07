/**
 * Product facts recorded from mcp_agent_mail_rust by `bun scripts/record-facts.ts`.
 *
 * Components import numbers, lists and evidence from here instead of hard-coding
 * them. Every number in data/facts.json has a "file:line" or command string in
 * `facts.sources` (keyed by its dotted path, e.g. "counts.tools"); perf.json and
 * the list files carry a `source` on each entry.
 *
 * `satisfies` checks each file against the shape components rely on, so a
 * regeneration that drops a field fails `bunx tsc`, while the exported types
 * keep every extra field the script records.
 */
import clientsJson from "@/data/clients.json";
import doctorJson from "@/data/doctor.json";
import factsJson from "@/data/facts.json";
import historyJson from "@/data/history.json";
import perfJson from "@/data/perf.json";
import toolsJson from "@/data/tools.json";
import tuiJson from "@/data/tui.json";

type CountKey =
  | "tools"
  | "resources"
  | "macros"
  | "cliCommands"
  | "cliPaths"
  | "robotCommands"
  | "doctorVerbs"
  | "failureModes"
  | "autoFixable"
  | "tuiScreens"
  | "themes"
  | "clients"
  | "verifyLanes"
  | "flags"
  | "webRoutes"
  | "crates"
  | "rustCode"
  | "rustLines"
  | "tests"
  | "e2eSuites"
  | "fuzzTargets"
  | "ciWorkflows"
  | "releases2026"
  | "commits"
  | "beadsClosed";

interface Facts {
  version: string;
  /** ISO date (YYYY-MM-DD) of the v{version} tag. */
  released: string;
  rustHead: { sha: string; date: string };
  counts: Record<CountKey, number>;
  crates: { name: string; role: string; files: number; lines: number; tests: number }[];
  sources: Record<string, string>;
}
interface Tools {
  tools: { name: string; cluster: string; description: string }[];
  resources: { uri: string; group: string }[];
  macros: { name: string; description: string }[];
  robot: { name: string; description: string }[];
  commands: string[];
}
interface Tui {
  screens: { key: string; name: string; summary: string }[];
  themes: { name: string; colors?: { bg: string; fg: string; accent: string } }[];
}
interface Doctor {
  modes: { id: string; subsystem: string; title: string; autoFixable: boolean }[];
  verbs: string[];
}
interface Clients {
  clients: { id: string; name: string; config: string }[];
}

export const facts = factsJson satisfies Facts;
export const tools = toolsJson satisfies Tools;
export const tui = tuiJson satisfies Tui;
export const doctor = doctorJson satisfies Doctor;
export const clients = clientsJson satisfies Clients;
export const perf = perfJson;
export const history = historyJson;

const thousands = new Intl.NumberFormat("en-US");

/** en-US thousands separators: 23115 → "23,115". */
export function fmt(n: number): string {
  return thousands.format(n);
}

/** Three significant digits with k/M/B: 1124764 → "1.12M", 23115 → "23.1k", 950 → "950". */
export function compact(n: number): string {
  const units: [number, string][] = [
    [1e9, "B"],
    [1e6, "M"],
    [1e3, "k"],
  ];
  for (let i = 0; i < units.length; i++) {
    const [size, suffix] = units[i];
    if (Math.abs(n) < size) continue;
    const v = Number((n / size).toPrecision(3));
    // 999,999 rounds to "1000k"; carry it to the next unit instead.
    if (Math.abs(v) >= 1000 && i > 0) return `${Number((n / units[i - 1][0]).toPrecision(3))}${units[i - 1][1]}`;
    return `${v}${suffix}`;
  }
  return fmt(Math.round(n));
}

/** The recorded source ("file:line" or command) for a dotted facts key, e.g. source("counts.tests"). */
export function source(key: string): string | undefined {
  return (facts.sources as Record<string, string>)[key];
}
