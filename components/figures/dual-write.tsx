import { Figure, Soon } from "@/components/home/parts";

/** One send: SQLite first, then the write-behind queue, the commit coalescer and the Git archive. */
export default function DualWrite() {
  return (
    <Figure title="The path of one message" tag="SQLite + Git">
      <Soon>A send flows into SQLite, through the write-behind queue and coalescer, into the per-project Git tree.</Soon>
    </Figure>
  );
}
