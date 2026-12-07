import EnginePanel from "@/components/live/engine-panel";
import Names from "@/components/live/names";
import LeaseCheck from "@/components/live/lease-check";
import Deadlock from "@/components/live/deadlock";
import Liveness from "@/components/live/liveness";
import DecisionSurface from "@/components/live/decision-surface";
import HealthGrade from "@/components/live/health-grade";
import Anomaly from "@/components/live/anomaly";
import Toon from "@/components/live/toon";
import Scrubber from "@/components/live/scrubber";
import s from "./lab.module.css";

/**
 * The product files the engine compiles (engine/build.rs): six whole modules by path, atc_outcomes.rs
 * whole beside the front of atc_engine.rs, and parts of share's scrub.rs and db's models.rs.
 */
const ENGINE_FILES = 10;

/**
 * Right under the console: a grid of small instruments, each running one piece of Agent Mail's own
 * Rust in the reader's browser, compiled to WebAssembly (engine/).
 */
export default function Lab() {
  return (
    <section className={s.lab} id="live" aria-labelledby="live-title">
      <div className="wrap">
        <div className={`${s.head} reveal`}>
          <p className="micro">Live in this tab</p>
          <h2 className="d3" id="live-title">
            Agent Mail&apos;s own Rust, <em className="g">running in your browser.</em>
          </h2>
          <p className="kicker">
            Each card runs the code Agent Mail itself runs, compiled to WebAssembly: the index that checks file leases,
            the rules that name agents, ATC&apos;s liveness and deadlock engines, the console&apos;s anomaly detector, the
            export scrubber and the TOON encoder behind robot mode. Change an input and the product answers.
          </p>
        </div>
        <div className={s.grid}>
          <Names />
          <LeaseCheck />
          <Deadlock />
          <Liveness />
          <DecisionSurface />
          <HealthGrade />
          <Anomaly />
          <Toon />
          <Scrubber />
        </div>
        <EnginePanel files={ENGINE_FILES} />
      </div>
    </section>
  );
}
