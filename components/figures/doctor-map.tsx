import { Figure, Soon } from "@/components/home/parts";

/** The doctor's failure-mode registry as a map by subsystem, the auto-fixable ones lit, and a fix/undo run. */
export default function DoctorMap() {
  return (
    <Figure title="Every failure mode am doctor knows" tag="am doctor">
      <Soon>Failure modes grouped by subsystem, the auto-fixable ones lit; then check, fix and undo.</Soon>
    </Figure>
  );
}
