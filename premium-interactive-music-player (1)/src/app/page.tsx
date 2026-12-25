import App from "@/components/App";
import { fixedColors } from "@/lib/settings";
import { getSiteSettings } from "@/lib/site-settings";
import { derivePalette } from "@/lib/theme/palette";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const settings = await getSiteSettings();
  const { bg, l1, accent, onAccent, ink, ink2 } = derivePalette(fixedColors(settings));
  // The admin's theme is in the first paint, so the page never flashes another colour.
  const theme = `:root{--bg:${bg};--l1:${l1};--accent:${accent};--on-accent:${onAccent};--ink:${ink};--ink-2:${ink2}}`;
  return (
    <>
      <style>{theme}</style>
      <App settings={settings} />
    </>
  );
}
