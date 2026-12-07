/*
 * Messages for the scrubber card. Every credential below is assembled from pieces at run time, so no
 * secret-shaped string sits in this file, and each is a repeated run of four characters: shaped like
 * the real thing for scrub.rs's patterns, and plainly not a key.
 */

export interface Sample {
  id: string;
  label: string;
  from: { agent: string; colour: string };
  to: string;
  thread: string;
  subject: string;
  body: string;
}

const j = (...parts: string[]) => parts.join("");
const run = (unit: string, times: number) => unit.repeat(times);

const GITHUB = j("gh", "p_", run("A1b2", 9));
const STRIPE = j("sk", "_li", "ve_", run("x9Y8", 6));
const ANTHROPIC = j("sk", "-an", "t-", "api03-", run("Qr7s", 6));
const AWS = j("AK", "IA", run("Z9Y8", 4));
const BEARER = j("Bea", "rer ", run("t0kN", 8));
const JWT = j("ey", "J", run("hDr0", 4), ".", "ey", "J", run("pLd1", 6), ".", run("s1Gn", 6));
const url = (scheme: string, user: string, pass: string, host: string) => j(scheme, ":/", "/", user, ":", pass, "@", host);

export const SAMPLES: Sample[] = [
  {
    id: "env",
    label: "Pasted .env",
    from: { agent: "GreenCastle", colour: "var(--a-green)" },
    to: "BlueLake",
    thread: "br-151",
    subject: "Handoff: billing worker on staging",
    body: [
      "Taking over br-151? The worker on staging reads:",
      "",
      "LOG_LEVEL=debug",
      j("DATABASE_URL=", url("postgres", "billing", run("Pw4x", 3), "db.staging.internal/billing")),
      j("STRIPE_SECRET_KEY=", STRIPE),
      j("ANTHROPIC_API_KEY=", ANTHROPIC),
      j("GITHUB_TOKEN=", GITHUB),
      j("AWS_ACCESS_KEY_ID=", AWS),
      "",
      "Ping me in the thread if the queue backs up.",
    ].join("\n"),
  },
  {
    id: "curl",
    label: "curl with a token",
    from: { agent: "RedStone", colour: "var(--a-red)" },
    to: "GoldFox",
    thread: "br-162",
    subject: "401 on /v1/leases even with $STAGING_API_TOKEN",
    body: [
      "Reproduced on staging:",
      "",
      "curl -s https://staging.acme.dev/v1/leases \\",
      j('  -b "am_session=', JWT, '" \\'),
      j('  -H "Authorization: ', BEARER, '"'),
      "",
      "The same call from my shell passes, so it is the scope of the token, not the route.",
    ].join("\n"),
  },
  {
    id: "db",
    label: "DB URL",
    from: { agent: "PurpleBear", colour: "var(--a-purple)" },
    to: "RedStone",
    thread: "br-158",
    subject: "Migration 0042: replica first",
    body: [
      "I hold migrations/0042_*.sql until 21:30. Connection strings for the run:",
      "",
      j("primary  ", url("postgresql", "migrator", run("Mg8r", 3), "pg-primary.internal:5432/app")),
      j("replica  ", url("mysql", "ro_user", run("R3pl", 3), "10.0.4.12:3306/app")),
      j("cache    ", url("redis", "default", run("C4ch", 3), "cache.internal:6379/0")),
      "",
      "The replica password rotates nightly; ask GoldFox before reusing it.",
    ].join("\n"),
  },
  {
    id: "clean",
    label: "Clean message",
    from: { agent: "BlueLake", colour: "var(--a-blue)" },
    to: "GreenCastle",
    thread: "br-123",
    subject: "[br-123] Session refactor ready for review",
    body: [
      "Moved token refresh into crates/auth/src/session.rs and released my lease on crates/auth/src/**.",
      "",
      "- the sender token: required check stays in the middleware",
      "- config still parses the KEY=VALUE pattern",
      "- token_count = 184467440737 in the metrics row is expected",
      "",
      "tests/auth.rs passes, 48 tests.",
    ].join("\n"),
  },
];
