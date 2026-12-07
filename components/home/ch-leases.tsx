import { Gauge, Hammer, ShieldCheck } from "lucide-react";
import { Chapter, Opener, Section } from "@/components/home/parts";
import LeasesArt from "@/components/art/leases-art";
import ReservationMap from "@/components/figures/reservation-map";
import { reservationOverlaps } from "@/components/figures/reservation-map-overlaps";
import GuardFigure from "@/components/figures/guard";
import { facts } from "@/lib/facts";

export default async function Leases() {
  const overlaps = await reservationOverlaps();
  const c = facts.counts;
  const slots = [
    {
      icon: Hammer,
      title: "Build slots",
      body: "Named, time-limited leases that queue heavy builds on a shared checkout, so ten agents don't all run cargo test at once. Switch them on with WORKTREES_ENABLED.",
    },
    {
      icon: Gauge,
      title: `${c.verifyLanes} verify lanes`,
      body: "am verify runs fmt, check, clippy, tests, end-to-end and bench lanes under a slot and records a receipt of every run.",
    },
    {
      icon: ShieldCheck,
      title: "Signed admission receipts",
      body: "A post-commit hook records a signed receipt for each commit the guard admitted, so a lease taken later never blocks pushing work that was already cleared.",
    },
  ];
  return (
    <Chapter id="leases">
      <Opener
        id="leases"
        title={
          <>
            Claim the files <em className="g">before you touch them.</em>
          </>
        }
        lede={
          <>
            An agent reserves the paths it is about to edit, exclusive or shared, with a time limit and a reason.
            Overlapping claims bounce with the holder&apos;s name, expired ones free themselves, and{" "}
            <b>a Git hook stops any commit that would touch another agent&apos;s files.</b>
          </>
        }
        facts={[
          { value: 5, label: "tools to reserve, check, renew, release and reclaim" },
          { value: "1 h", label: "a typical lease, renewed while the work goes on" },
          { value: 3, label: "Git hooks by default: pre-commit, post-commit and pre-push" },
          { value: "100k", label: "reservations in one consistent snapshot" },
        ]}
        art={<LeasesArt />}
      />
      <Section
        split
        eyebrow="Reservations"
        title={
          <>
            Who holds what, <em className="g">at a glance.</em>
          </>
        }
        kicker="Pick an agent and a glob to claim. Globs conflict in both directions, so src/** and src/lib.rs collide whichever comes first; the reply names the holder and when the lease runs out."
        points={[
          <>
            <b>Reasons are task IDs.</b> Leases carry the Beads issue they serve, so the map reads like a plan.
          </>,
          <>
            <b>Stale claims are reclaimable.</b> After inactivity checks against Git and the filesystem, a stuck
            lease can be force-released.
          </>,
          <>
            <b>Checking is free.</b> A conflict check reads without writing anything.
          </>,
        ]}
      >
        <ReservationMap table={overlaps} />
      </Section>
      <Section
        split
        eyebrow="The guard"
        title={
          <>
            The commit hook <em className="g">holds the line.</em>
          </>
        }
        kicker="Install the guard once per repository. A commit that touches files another agent holds exclusively is refused with the holder's name; your own leases never block you, and existing hooks keep running."
      >
        <GuardFigure />
      </Section>
      <Section
        eyebrow="Shared machines"
        title={
          <>
            Leases for builds, <em className="g">not just files.</em>
          </>
        }
      >
        <ul className="cards">
          {slots.map((r) => (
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
