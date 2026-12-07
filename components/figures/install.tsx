import type { ReactNode } from "react";
import { Figure } from "@/components/home/parts";
import CopyButton from "@/components/home/copy-button";
import { siteConfig } from "@/lib/content";
import s from "./install.module.css";

/*
 * Four ways in, one panel each. The platform switch is a radio group read by CSS (:has), so this
 * stays a server component; only the copy buttons run in the browser. The panels share one grid
 * cell, so the figure is as tall as the tallest and never jumps when the platform changes.
 */

/** README.md:343-347 in mcp_agent_mail_rust. */
const DOCKER = [
  "docker run -d --name agent-mail -p 127.0.0.1:8765:8765 \\",
  '  -e HTTP_BEARER_TOKEN="$(openssl rand -hex 32)" \\',
  "  -v agent-mail-data:/data/mailbox \\",
  "  ghcr.io/dicklesworthstone/mcp_agent_mail_rust:latest",
].join("\n");

/** README.md:380-382 in mcp_agent_mail_rust. */
const SOURCE = [
  "git clone https://github.com/Dicklesworthstone/mcp_agent_mail_rust",
  "cd mcp_agent_mail_rust",
  "./install-local.sh          # builds release, installs to ~/.local/bin",
].join("\n");

/** The release key the installers pin (README.md:304). */
const KEY_ID = "1BBD79B28BF718D0";

interface Platform {
  id: string;
  label: string;
  shell: string;
  prompt: string;
  targets: string;
  command: string;
  steps: { title: string; body: ReactNode }[];
  tip: ReactNode;
}

const c = (x: string) => <code className="c">{x}</code>;

/*
 * What each path does, from mcp_agent_mail_rust: README.md:300-304 (minisign then SHA-256,
 * ~/.local/bin, PATH, detected agents configured for HTTP MCP); install.ps1:9 and :34 (the Windows
 * directory) and :414 (winget and scoop for minisign); README.md:341-350 (GHCR tags, non-root
 * `serve --no-tui`, the /data/mailbox volume, the bearer token); install-local.sh:2,17,66 (cargo
 * build, ~/.local/bin or $DEST).
 */
const platforms: Platform[] = [
  {
    id: "unix",
    label: "macOS & Linux",
    shell: "bash",
    prompt: "$",
    targets: "x86_64 and arm64",
    command: siteConfig.install.unix,
    steps: [
      {
        title: "Verifies the release",
        body: <>Checks the minisign signature on the checksums, then the archive&apos;s SHA-256, before unpacking.</>,
      },
      { title: "Installs am", body: <>Puts {c("am")} and {c("mcp-agent-mail")} in {c("~/.local/bin")} and can add it to your PATH.</> },
      { title: "Configures your agents", body: <>Points each coding agent it finds at {c("127.0.0.1:8765/mcp/")}.</> },
      { title: "Starts with am", body: <>Run {c("am")}: the server on port 8765 and the console in your terminal.</> },
    ],
    tip: (
      <>
        The installer checks signatures with minisign: {c("brew install minisign")} on macOS,{" "}
        {c("apt install minisign xz-utils")} on Debian 12+ and Ubuntu 24.04+.
      </>
    ),
  },
  {
    id: "windows",
    label: "Windows",
    shell: "PowerShell",
    prompt: "PS>",
    targets: "x86_64",
    command: siteConfig.install.windows,
    steps: [
      {
        title: "Verifies the release",
        body: <>Checks the minisign-signed checksums with the same pinned key before expanding the archive.</>,
      },
      {
        title: "Installs am",
        body: (
          <>
            Puts {c("am.exe")} and {c("mcp-agent-mail.exe")} in {c("%LOCALAPPDATA%\\Programs\\mcp-agent-mail")} and adds it
            to PATH.
          </>
        ),
      },
      { title: "Configures your agents", body: <>{c("am setup run")} writes each detected agent&apos;s MCP config.</> },
      { title: "Starts with am", body: <>Run {c("am")}: the server on port 8765 and the console in your terminal.</> },
    ],
    tip: (
      <>
        PowerShell verifies with minisign too: {c("winget install jedisct1.minisign")} or {c("scoop install minisign")}.
      </>
    ),
  },
  {
    id: "docker",
    label: "Docker",
    shell: "bash",
    prompt: "$",
    targets: "linux/amd64 and linux/arm64",
    command: DOCKER,
    steps: [
      { title: "Pulls the image", body: <>Each release is published to GHCR as {c("vX.Y.Z")}, {c("X.Y.Z")}, {c("0.3")} and {c("latest")}.</> },
      { title: "Serves MCP on 8765", body: <>{c("mcp-agent-mail serve")} runs as a non-root user, at {c("/mcp/")}.</> },
      { title: "Keeps mail in a volume", body: <>The Git archive and SQLite live in {c("agent-mail-data")}, so mail outlives the container.</> },
      { title: "Asks for the token", body: <>Clients send {c("Authorization: Bearer <token>")} with every request.</> },
    ],
    tip: <>Keep the published port on 127.0.0.1 unless remote agents should reach it. Podman takes the same command.</>,
  },
  {
    id: "source",
    label: "From source",
    shell: "bash",
    prompt: "$",
    targets: "Rust nightly",
    command: SOURCE,
    steps: [
      { title: "Builds the release", body: <>{c("install-local.sh")} runs {c("cargo build")} on the pinned nightly toolchain.</> },
      { title: "Installs am", body: <>To {c("~/.local/bin")}, or to {c("DEST")} if you set it.</> },
      { title: "Configures your agents", body: <>{c("am setup run")} writes each detected agent&apos;s MCP config.</> },
      { title: "Starts with am", body: <>Run {c("am")}: the server on port 8765 and the console in your terminal.</> },
    ],
    tip: <>rustup reads {c("rust-toolchain.toml")} and fetches the pinned nightly on the first build.</>,
  },
];

/** Colours one shell line: commands, flags, strings, pipes and comments. */
function shellLine(line: string, prompt: string): ReactNode {
  const out: ReactNode[] = [];
  const continued = /^\s/.test(line);
  // A continuation line's indent comes from CSS (.cont): kept as text, its spaces would be a break
  // opportunity, and a long word after them (the image name) would leave an empty line on a phone.
  const text = continued ? line.trimStart() : line;
  let command = !continued;
  const re = /("[^"]*")|(\s#.*$)|((?<=^|\s)-{1,2}[A-Za-z][\w-]*)|(\s\|\s)|(\s\\$)|(\s+)|([^\s"]+)/g;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(text))) {
    const [t, str, comment, flag, pipe, cont, space] = m;
    if (str) out.push(<span key={k++} className="s">{t}</span>);
    else if (comment) out.push(<span key={k++} className="m">{t}</span>);
    else if (flag) out.push(<span key={k++} className="n">{t}</span>);
    else if (pipe) {
      out.push(<span key={k++} className="p">{t}</span>);
      command = true;
    } else if (cont) out.push(<span key={k++} className="p">{t}</span>);
    else if (space) out.push(t);
    else if (command) {
      out.push(<span key={k++} className="k">{t}</span>);
      command = false;
    } else out.push(t);
  }
  return (
    <span className={continued ? `${s.line} ${s.cont}` : s.line}>
      {!continued && (
        <span className={`p ${s.prompt}`} aria-hidden="true">
          {prompt}{" "}
        </span>
      )}
      {out}
    </span>
  );
}

/** Install commands by platform, each with a copy button, and what the installer does. */
export default function InstallFigure() {
  return (
    <Figure
      title="Install"
      tag="Signed releases"
      foot={
        <>
          Commands from the Installation section of README.md in mcp_agent_mail_rust. Releases since v0.3.31 are signed
          with the maintainer&apos;s minisign key, id <code className={s.key}>{KEY_ID}</code>, pinned in both installers.
        </>
      }
    >
      <div className={s.root}>
        <div className={`seg ${s.seg}`} role="radiogroup" aria-label="Platform">
          {platforms.map((p, i) => (
            <span key={p.id} className={s.opt}>
              <input className="sr" type="radio" name="install-platform" id={`install-${p.id}`} value={p.id} defaultChecked={i === 0} />
              <label htmlFor={`install-${p.id}`}>{p.label}</label>
            </span>
          ))}
        </div>
        <div className={s.panels}>
          {platforms.map((p) => (
            <section key={p.id} className={s.panel} data-id={p.id} aria-label={`Install on ${p.label}`}>
              <div className="well">
                <div className="well-head">
                  <span>
                    {p.shell} <span className={s.targets}>· {p.targets}</span>
                  </span>
                  <CopyButton text={p.command} />
                </div>
                <pre className={s.pre}>
                  <code>
                    {p.command.split("\n").map((line, i) => (
                      <span key={i}>{shellLine(line, p.prompt)}</span>
                    ))}
                  </code>
                </pre>
              </div>
              <ol className={s.steps}>
                {p.steps.map((st, i) => (
                  <li key={i}>
                    <span className={`${s.n} num`} aria-hidden="true">
                      {i + 1}
                    </span>
                    <div>
                      <b>{st.title}</b>
                      <p>{st.body}</p>
                    </div>
                  </li>
                ))}
              </ol>
              <p className={s.tip}>
                <b>Tip</b>
                <span>{p.tip}</span>
              </p>
            </section>
          ))}
        </div>
      </div>
    </Figure>
  );
}
