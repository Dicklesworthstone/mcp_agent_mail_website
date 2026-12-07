import { Chapter, Opener, Section } from "@/components/home/parts";
import SpeedArt from "@/components/art/speed-art";
import PerfWins from "@/components/figures/perf-wins";
import ReleaseTrend from "@/components/figures/release-trend";
import LatencyTable from "@/components/figures/latency-table";
import GrowthFigure from "@/components/figures/growth";
import { compact, facts, fmt } from "@/lib/facts";

export default function Speed() {
  const c = facts.counts;
  return (
    <Chapter id="speed">
      <Opener
        id="speed"
        title={
          <>
            Measured first. <em className="g">Then made fast.</em>
          </>
        }
        lede={
          <>
            Every number in this chapter comes from a benchmark, a profile or a release smoke test checked into the
            repository. When a swarm found a slow path, it was <b>measured, fixed and measured again</b>, release
            after release.
          </>
        }
        facts={[
          { value: "36×", label: "faster archive writes for a 100-message batch at p95" },
          { value: "9×", label: "lower inbox p99 under sustained load, v0.3.38 against v0.3.37" },
          { value: "53×", label: "less CPU per reservation lookup" },
          { value: "114 ms", label: "server cold start at p95, peaking under 72 MiB" },
        ]}
        art={<SpeedArt />}
      />
      <Section
        split
        eyebrow="Profiled wins"
        title={
          <>
            Where the time went, <em className="g">and where it goes now.</em>
          </>
        }
        kicker="Each pair is the same workload before and after one fix, from the repository's own performance artifacts."
      >
        <PerfWins />
      </Section>
      <Section
        split
        eyebrow="Release over release"
        title={
          <>
            Faster with <em className="g">every release.</em>
          </>
        }
        kicker="The release smoke test runs the same swarm against two builds, back to back on one machine. v0.3.38 cut inbox p99 under sustained load ninefold against v0.3.37, and v0.3.39 granted leases three times faster than v0.3.38 in a 60-agent swarm."
      >
        <ReleaseTrend />
      </Section>
      <Section
        eyebrow="Hot paths"
        title={
          <>
            Measured in <em className="g">microseconds.</em>
          </>
        }
        kicker="Median and tail latencies for the calls agents make most, the search index, and the console's render loop."
      >
        <LatencyTable />
      </Section>
      <Section
        eyebrow="Built in the open"
        title={
          <>
            {compact(c.rustLines)} lines of Rust, <em className="g">{fmt(c.tests)} tests.</em>
          </>
        }
        kicker={`Ten months from the first commit to v${facts.version}: ${fmt(c.commits)} commits, ${c.releases2026} tagged versions and ${fmt(
          c.beadsClosed,
        )} tracked issues closed, with the test count growing alongside the code.`}
      >
        <GrowthFigure />
      </Section>
    </Chapter>
  );
}
