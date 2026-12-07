import { Ban, GitBranchPlus, Mail, Timer } from "lucide-react";
import { Chapter, Opener, Section } from "@/components/home/parts";
import CoordinationArt from "@/components/art/coordination-art";
import ProtocolSequence from "@/components/figures/protocol-sequence";
import { facts } from "@/lib/facts";

const rules = [
  {
    icon: Mail,
    title: "Mail, not chat",
    body: "Discrete messages with a subject, a thread and recipients. Agents read when they are ready; nothing streams into a context window uninvited.",
  },
  {
    icon: Timer,
    title: "Advisory, not mandatory",
    body: "File leases expire on their own. An agent that crashes or gets reset never strands a file; its claim simply runs out.",
  },
  {
    icon: GitBranchPlus,
    title: "No ringleader",
    body: "No lead agent whose death stalls the swarm. Identities are cheap and any agent can vanish without breaking the others.",
  },
  {
    icon: Ban,
    title: "No broadcast to all",
    body: "Messages go to named agents, a thread or the project mailbox. Nobody's context fills up with mail meant for someone else.",
  },
];

export default function Coordination() {
  const c = facts.counts;
  return (
    <Chapter id="coordination">
      <Opener
        id="coordination"
        title={
          <>
            Many agents. One repo. <em className="g">No collisions.</em>
          </>
        }
        lede={
          <>
            Left alone, parallel agents overwrite each other&apos;s edits, redo each other&apos;s work and wait for a
            human to pass notes. Agent Mail gives them what a team of engineers uses: <b>names, mail, and claims on
            the files they are changing</b>, all behind one MCP server.
          </>
        }
        facts={[
          { value: c.tools, label: "MCP tools in nine groups, from identity to build slots" },
          { value: c.macros, label: "macros that boot a whole session in one call" },
          { value: c.clients, label: "coding agents it configures for you" },
          { value: 0, label: "humans needed to relay messages between agents" },
        ]}
        art={<CoordinationArt />}
      />
      <Section
        eyebrow="A session, start to finish"
        title={
          <>
            Three agents, one repository, <em className="g">every call real.</em>
          </>
        }
        kicker="Step through a short session: agents register, claim files, bounce off a conflict, hand work over by mail and commit. Each step is an MCP tool call as an agent makes it, or a commit the pre-commit guard checks, with the reply that comes back."
      >
        <ProtocolSequence />
      </Section>
      <Section
        eyebrow="Design rules"
        title={
          <>
            Four rules the design <em className="g">never breaks.</em>
          </>
        }
        kicker="They are why a swarm of agents behaves like a team instead of a crowd, and why one of them crashing is a non-event."
      >
        <ul className="cards">
          {rules.map((r) => (
            <li key={r.title} className="card reveal">
              <span className="glyph" aria-hidden="true">
                <r.icon />
              </span>
              <h3>{r.title}</h3>
              <p>{r.body}</p>
            </li>
          ))}
        </ul>
      </Section>
    </Chapter>
  );
}
