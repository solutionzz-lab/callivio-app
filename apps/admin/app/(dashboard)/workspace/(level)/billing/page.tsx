import { BillingSectionNav } from "@/components/billing-section-nav";
import { LivePlanSurface } from "@/components/live-plan-surface";

export default function PlanPage() {
  return <div className="flex flex-col gap-6"><BillingSectionNav /><LivePlanSurface /></div>;
}
