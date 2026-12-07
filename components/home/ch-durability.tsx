import { Chapter, Opener, Section } from "@/components/home/parts";
import DurabilityArt from "@/components/art/durability-art";
import DualWrite from "@/components/figures/dual-write";
import CrashTest from "@/components/figures/crash-test";
import DoctorMap from "@/components/figures/doctor-map";
import { facts, fmt } from "@/lib/facts";

export default function Durability() {
  const c = facts.counts;
  return (
    <Chapter id="durability">
      <Opener
        id="durability"
        title={
          <>
            One write. Two homes. <em className="g">Nothing lost.</em>
          </>
        }
        lede={
          <>
            Every message lands in SQLite for fast reads and in a per-project Git archive as Markdown you can open,
            diff and blame. If the live database is ever damaged, the ledger rebuilds it; and when a 60-agent swarm
            was killed mid-run, <b>every acknowledged message survived the restart.</b>
          </>
        }
        facts={[
          { value: fmt(8090), label: "acknowledged messages, all intact after a SIGKILL mid-swarm" },
          { value: c.failureModes, label: "failure modes am doctor knows how to diagnose" },
          { value: c.autoFixable, label: "of them it repairs by itself, and can undo" },
          { value: 7, label: "mailbox health states, each with its own read and write rights" },
        ]}
        art={<DurabilityArt />}
      />
      <Section
        split
        eyebrow="Dual write"
        title={
          <>
            Fast reads from SQLite. <em className="g">The truth in Git.</em>
          </>
        }
        kicker="A send writes the database first, then queues Markdown copies for the archive; a commit coalescer folds bursts of writes into a few commits. Reads never wait for Git, and the archive catches up from the database in the background."
        points={[
          <>
            <b>FrankenSQLite underneath.</b> A pure-Rust SQLite engine with concurrent writers, in WAL mode with
            bounded waits.
          </>,
          <>
            <b>Human-auditable.</b> Every message is a file under messages/YYYY/MM with per-agent inbox and outbox
            copies.
          </>,
          <>
            <b>No merge conflicts.</b> Agents never resolve Git conflicts over mail; the server owns the archive.
          </>,
        ]}
      >
        <DualWrite />
      </Section>
      <Section
        split
        eyebrow="Crash test"
        title={
          <>
            Pull the plug <em className="g">in the middle of a swarm.</em>
          </>
        }
        kicker="The release smoke test runs sixty agents across three projects, kills the server with SIGKILL halfway through, restarts it, and counts. Every acknowledged send is there, and an independent SQLite integrity check passes."
      >
        <CrashTest />
      </Section>
      <Section
        split
        eyebrow="am doctor"
        title={
          <>
            A doctor that <em className="g">can undo its own work.</em>
          </>
        }
        kicker={`am doctor knows ${c.failureModes} ways a mailbox can go wrong, across eleven subsystems. Its fixes look before they touch anything, back up every byte they change, never delete, and come back out exactly with am doctor undo.`}
      >
        <DoctorMap />
      </Section>
    </Chapter>
  );
}
