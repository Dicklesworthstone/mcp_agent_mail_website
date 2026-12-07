import { Figure, Soon } from "@/components/home/parts";

/** Agent health grades: five weighted signals rolled into A to F. */
export default function HealthCards() {
  return (
    <Figure title="Health grades for a working swarm" tag="am robot agents --health">
      <Soon>Report cards with the five weighted signals and the grade they add up to.</Soon>
    </Figure>
  );
}
