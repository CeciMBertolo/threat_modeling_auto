import { redirect } from "next/navigation";
import { authorized } from "@/server/security/auth";
import { MetricsDashboard } from "@/components/metrics-dashboard";
export const dynamic = "force-dynamic";
export default async function MetricsPage() {
  if (!(await authorized())) redirect("/login");
  return <MetricsDashboard />;
}
