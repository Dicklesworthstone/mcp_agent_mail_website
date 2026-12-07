import { Figure, Soon } from "@/components/home/parts";

/** Idempotent retries, durable inbox event cursors, and per-recipient delivery receipts. */
export default function DeliveryFigure() {
  return (
    <Figure title="A timeout, a retry and a restart" tag="Delivery guarantees">
      <Soon>A send times out and is retried with its idempotency key; a monitor restarts and resumes from its cursor.</Soon>
    </Figure>
  );
}
