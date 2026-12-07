import Hero from "@/components/home/hero";
import Lab from "@/components/home/lab";
import Jobs from "@/components/home/jobs";
import Coordination from "@/components/home/ch-coordination";
import Mail from "@/components/home/ch-mail";
import Leases from "@/components/home/ch-leases";
import Durability from "@/components/home/ch-durability";
import Atc from "@/components/home/ch-atc";
import Console from "@/components/home/ch-console";
import Speed from "@/components/home/ch-speed";
import Start from "@/components/home/ch-start";
import type { ChapterId } from "@/lib/content";

/**
 * The whole tour: the hero with the live console, then the eight chapters. The home page shows it
 * from the top; each chapter's own page (/mail, /atc, …) shows the same tour opened at its chapter
 * (`start`), so a shared link lands where it points and carries that chapter's card.
 */
export default function Tour({ start }: { start?: ChapterId }) {
  return (
    <main id="main-content" tabIndex={-1} data-start={start}>
      <Hero />
      <Lab />
      <Jobs />
      <Coordination />
      <Mail />
      <Leases />
      <Durability />
      <Atc />
      <Console />
      <Speed />
      <Start />
    </main>
  );
}
