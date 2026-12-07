import { Figure, Soon } from "@/components/home/parts";

/** The first calls an agent makes, as MCP calls and as am commands. */
export default function QuickStart() {
  return (
    <Figure title="A first session" tag="MCP · am">
      <Soon>macro_start_session, send_message, fetch_inbox and acknowledge_message, then the same from the shell.</Soon>
    </Figure>
  );
}
