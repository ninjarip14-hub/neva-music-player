import App from "@/components/App";
import { DEFAULT_SETTINGS, fixedColors } from "@/lib/settings";
import { derivePalette } from "@/lib/theme/palette";

export default function HomePage() {
  const { bg, l1, accent, onAccent, ink, ink2 } = derivePalette(fixedColors(DEFAULT_SETTINGS));
  const theme = `:root{--bg:${bg};--l1:${l1};--accent:${accent};--on-accent:${onAccent};--ink:${ink};--ink-2:${ink2}}`;
  return (
    <>
      <style>{theme}</style>
      <App settings={DEFAULT_SETTINGS} />
    </>
  );
}
