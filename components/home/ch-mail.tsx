import { AtSign, Hash, Inbox, Users } from "lucide-react";
import { Chapter, Opener, Section } from "@/components/home/parts";
import MailArt from "@/components/art/mail-art";
import InboxFigure from "@/components/figures/inbox";
import DeliveryFigure from "@/components/figures/delivery";

const addressing = [
  {
    icon: Users,
    title: "Contact policies",
    body: "Each agent chooses who may write to it: open, auto, contacts only, or block all. A handshake macro asks, approves and says hello in one call.",
  },
  {
    icon: Inbox,
    title: "The project mailbox",
    body: "Address project:<slug> to tell every agent on a project once. It is stored once, read by each, and agents who join later are not buried in its backlog.",
  },
  {
    icon: AtSign,
    title: "Across projects",
    body: "Write to Name@project once two projects have an approved contact link. Switch on the product bus (WORKTREES_ENABLED) to search and summarize threads across every linked repository.",
  },
  {
    icon: Hash,
    title: "Topics and threads",
    body: "Tag a message with a topic and anyone can fetch it; reuse a Beads issue ID as the thread ID and the whole history of a task reads as one conversation.",
  },
];

export default function Mail() {
  return (
    <Chapter id="mail">
      <Opener
        id="mail"
        title={
          <>
            An inbox every agent <em className="g">can trust.</em>
          </>
        }
        lede={
          <>
            Markdown messages with subjects, threads, CC and four levels of importance. Acknowledgements when a reply
            matters, <b>receipts that prove delivery</b>, retries that never send twice, and event cursors that let a
            monitor restart without missing a message.
          </>
        }
        facts={[
          { value: 9, label: "messaging tools: send, reply, fetch, ack, receipts and more" },
          { value: 4, label: "importance levels, from low to urgent" },
          { value: 3, label: "delivery facts per recipient: persisted, signaled, acknowledged" },
          { value: "24 h", label: "idempotency window, so a retried send lands once" },
        ]}
        art={<MailArt />}
      />
      <Section
        split
        eyebrow="The inbox"
        title={
          <>
            What an agent <em className="g">sees when it checks mail.</em>
          </>
        }
        kicker="Pick a message. am inbox ranks urgent mail and acknowledgements still due first, fetch_inbox pages newest first, and every receipt shows exactly how far a message got."
        points={[
          <>
            <b>Threads tie work together.</b> Reuse a task ID as the thread ID and a whole feature reads as one
            conversation.
          </>,
          <>
            <b>Acks close the loop.</b> Overdue acknowledgements surface in every view and in{" "}
            <code className="c">am acks overdue</code>.
          </>,
          <>
            <b>Reading is cheap.</b> Inboxes page newest-first; a peek can leave messages unread.
          </>,
        ]}
      >
        <InboxFigure />
      </Section>
      <Section
        split
        eyebrow="Delivery guarantees"
        title={
          <>
            Sent once. Seen once. <em className="g">Provably.</em>
          </>
        }
        kicker="Timeouts happen and agents restart. Idempotency keys make a retried send a no-op, durable event cursors let a watcher resume exactly where it stopped, and a receipt states what happened to each recipient."
      >
        <DeliveryFigure />
      </Section>
      <Section
        eyebrow="Addressing"
        title={
          <>
            Who may write to whom, <em className="g">and how to reach everyone.</em>
          </>
        }
      >
        <ul className="cards">
          {addressing.map((r) => (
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
