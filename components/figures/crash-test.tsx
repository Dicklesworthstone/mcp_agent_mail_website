import { Figure, Soon } from "@/components/home/parts";

/** The 60-agent SIGKILL smoke test: sends over time, the kill, the restart, and the count afterwards. */
export default function CrashTest() {
  return (
    <Figure title="Sixty agents, one SIGKILL" tag="Release smoke test">
      <Soon>Acknowledged sends over the run, the kill, the restart, and every one of them still there.</Soon>
    </Figure>
  );
}
