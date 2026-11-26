import { redirect } from "next/navigation";
import { authorized } from "@/server/security/auth";
import ThreatModelStudio from "@/components/threat-model-studio";
export const dynamic = "force-dynamic";
export default async function Home() {
  if (!(await authorized())) redirect("/login");
  return <ThreatModelStudio />;
}
