import { Figure, Soon } from "@/components/home/parts";

/** Install commands by platform, each with a copy button, and what the installer does. */
export default function InstallFigure() {
  return (
    <Figure title="Install" tag="Signed releases">
      <Soon>macOS and Linux, Windows, Docker and source, each one line with a copy button.</Soon>
    </Figure>
  );
}
