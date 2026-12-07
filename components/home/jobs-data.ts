import type { ChapterId } from "@/lib/content";

/**
 * The chapters a job links to, by name and colour. Kept here rather than read from lib/content.ts,
 * which would carry the whole site's copy into the browser with this client component.
 */
export const chapterLook: Partial<Record<ChapterId, { label: string; colour: string }>> = {
  mail: { label: "Mail", colour: "var(--k-cyan)" },
  leases: { label: "Leases", colour: "var(--k-teal)" },
  durability: { label: "Durability", colour: "var(--k-green)" },
  atc: { label: "ATC", colour: "var(--k-amber)" },
  console: { label: "Console", colour: "var(--k-orange)" },
  start: { label: "Start", colour: "var(--k-rose)" },
};

/** One problem a swarm runs into: how it goes today, how it goes with Agent Mail, and where to read more. */
export interface Job {
  id: string;
  label: string;
  title: string;
  today: string[];
  todayNote: string;
  withMail: string[];
  withNote: string;
  chapter: ChapterId;
  more: string;
}

export const jobs: Job[] = [
  {
    id: "parallel",
    label: "Run a swarm on one repository",
    title: "Five agents, one checkout, no collisions",
    today: ["Two agents edit src/auth", "Neither knows", "Conflict at merge time", "You untangle it"],
    todayNote: "Parallel agents overwrite each other, and the damage shows up only when the branches meet.",
    withMail: ["Claim src/auth/** with a reason", "A second claim bounces, naming the holder", "It picks other work or asks by mail", "The guard refuses commits on held files"],
    withNote: "Claims are checked the moment they are taken and, with am guard installed, again at every commit, so a collision surfaces before it lands.",
    chapter: "leases",
    more: "File leases and the guard",
  },
  {
    id: "handoff",
    label: "Hand work to the next agent",
    title: "Handoffs without a human in the middle",
    today: ["An agent finishes a step", "You paste its context into another chat", "Details get lost"],
    todayNote: "Every handoff runs through you, and whatever you forget to copy is gone.",
    withMail: ["send_message to BlueLake in thread br-412", "BlueLake's fetch_inbox picks it up", "summarize_thread catches it up", "acknowledge_message closes the loop"],
    withNote: "Agents write to each other by name, in threads that carry the task's ID, and acknowledgements show what landed.",
    chapter: "mail",
    more: "Threads, acks and receipts",
  },
  {
    id: "quiet",
    label: "Notice an agent that went quiet",
    title: "Catch a stalled agent before its files do",
    today: ["An agent hangs, holding leases", "The others wait on its files", "You notice an hour later"],
    todayNote: "A crashed pane looks exactly like a busy one, and its claims block everyone behind it.",
    withMail: ["ATC learns each agent's rhythm", "Silence passes its tail-risk threshold", "Suspect, then release, by expected loss", "Each call logged with its evidence"],
    withNote: "ATC weighs probing, waiting and releasing by their cost, and in live mode frees a dead agent's leases.",
    chapter: "atc",
    more: "How ATC decides",
  },
  {
    id: "deadlock",
    label: "Break a deadlock",
    title: "Two agents waiting on each other, found in a tick",
    today: ["A holds auth, wants db", "B holds db, wants auth", "Both wait forever"],
    todayNote: "Crossed claims stall both agents silently, and nothing tells you why.",
    withMail: ["Each blocked claim is an edge", "Tarjan's search finds the cycle", "The likeliest stale holder is named", "In live mode, every agent in it gets word"],
    withNote: "ATC keeps a conflict graph for each project and checks it for cycles on every tick; out of the box it records each cycle, and in live mode it mails the agents in it.",
    chapter: "atc",
    more: "Air traffic control",
  },
  {
    id: "robot",
    label: "Let agents check in cheaply",
    title: "The whole picture in one call, in fewer tokens",
    today: ["Poll several tools", "Parse verbose JSON", "Spend context on boilerplate"],
    todayNote: "Agents burn their context window just finding out what changed.",
    withMail: ["am robot status", "Alerts, each with its severity", "The next commands to run", "TOON output, about a quarter fewer tokens"],
    withNote: "Robot mode answers in TOON at a terminal and JSON in a pipe, and every reply says what to do next.",
    chapter: "console",
    more: "Robot mode",
  },
  {
    id: "crash",
    label: "Survive a crash mid-swarm",
    title: "Kill the server. Lose nothing.",
    today: ["The process dies", "In-flight writes vanish", "Agents disagree about what was sent"],
    todayNote: "A crash in the middle of a busy session leaves no trustworthy record of who said what.",
    withMail: ["SQLite commits first, Git follows", "Restart and carry on", "8,090 acknowledged sends, 0 lost", "am doctor repairs, and can undo"],
    withNote: "The release smoke test kills a sixty-agent swarm with SIGKILL and counts every acknowledged message afterwards.",
    chapter: "durability",
    more: "Durability",
  },
  {
    id: "setup",
    label: "Wire up every coding agent",
    title: "One command configures every agent it finds",
    today: ["Edit each tool's MCP config", "A different file and format for each", "Configs drift"],
    todayNote: "Every coding agent wants its own config file, and they quietly fall out of step.",
    withMail: ["am setup run", "Each detected client's config written for it", "am setup status reports drift"],
    withNote: "Eleven clients are supported (Claude Code, Codex, Gemini, Cursor, Windsurf, Cline and five more), all pointed at one server.",
    chapter: "start",
    more: "Install and set up",
  },
  {
    id: "share",
    label: "Share a mailbox with a reviewer",
    title: "Hand over the whole history, safely",
    today: ["Screenshots and pasted logs", "A secret slips through", "No proof of what was sent"],
    todayNote: "Showing someone what your agents did means leaking more than you meant to.",
    withMail: ["am share scrubs secrets out", "Optionally signs (Ed25519) and encrypts (age)", "Publishes a static, searchable site", "am share verify checks every file"],
    withNote: "A whole mailbox becomes a bundle you can send, archive or publish, its messages scrubbed of tokens, keys and passwords on the way out.",
    chapter: "console",
    more: "Share and export",
  },
];
