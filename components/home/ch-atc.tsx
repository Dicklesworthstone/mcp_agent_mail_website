import { Chapter, Opener, Section } from "@/components/home/parts";
import AtcArt from "@/components/art/atc-art";
import AtcRadar from "@/components/figures/atc-radar";
import HealthCards from "@/components/figures/health-cards";

export default function Atc() {
  return (
    <Chapter id="atc">
      <Opener
        id="atc"
        title={
          <>
            Air traffic control <em className="g">for your swarm.</em>
          </>
        }
        lede={
          <>
            ATC is a controller built into the server. It learns each agent&apos;s rhythm, notices when one goes
            quiet, catches leases stuck in a deadlock, and <b>weighs every action by its expected cost</b> before it takes
            it, writing its reasoning to an evidence ledger you can replay.
          </>
        }
        facts={[
          { value: 4, label: "rollout modes, from shadow to live" },
          { value: "3σ", label: "of silence past an agent's own rhythm before it is suspected" },
          { value: 5, label: "weighted signals in every agent's health grade" },
          { value: 19, label: "tuning knobs, each one explained by am config atc" },
        ]}
        art={<AtcArt />}
      />
      <Section
        split
        eyebrow="Decisions"
        title={
          <>
            Watch it decide, <em className="g">and see why.</em>
          </>
        }
        kicker="Every action has a price: probing a busy agent wastes its time, waiting on a dead one strands its files. ATC prices each choice against the evidence and picks the cheapest, and in shadow mode it only writes down what it would have done."
        points={[
          <>
            <b>Learns from outcomes.</b> Each decision is checked against what actually happened, and the model
            recalibrates.
          </>,
          <>
            <b>Fails safe.</b> When its predictions drift, it drops into a safe mode until it has been right twenty
            times in a row.
          </>,
          <>
            <b>Replayable.</b> am atc simulate replays a proposed policy against past decisions without changing
            anything.
          </>,
        ]}
      >
        <AtcRadar />
      </Section>
      <Section
        split
        eyebrow="Agent health"
        title={
          <>
            A report card <em className="g">for every agent.</em>
          </>
        }
        kicker="Ack discipline, lease hygiene, contact etiquette, response time and recent activity roll up into a grade from A to F over a rolling thirty days. Anything at C or below is flagged for a look."
      >
        <HealthCards />
      </Section>
    </Chapter>
  );
}
