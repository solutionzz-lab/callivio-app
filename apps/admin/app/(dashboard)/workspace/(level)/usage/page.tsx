import { BillingSectionNav } from "@/components/billing-section-nav";
import { LiveUsageSurface } from "@/components/live-usage-surface";

export default function SettingsUsagePage() {
  return <div className="flex flex-col gap-6"><BillingSectionNav /><LiveUsageSurface /></div>;
}
