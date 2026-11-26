import { redirect } from "next/navigation";
import { authorized } from "@/server/security/auth";
import ThreatModelStudio from "@/components/threat-model-studio";
import { analysisEnabled } from "@/server/deployment";
export const dynamic = "force-dynamic";
export default async function Home() {
  if (!(await authorized())) redirect("/login");
  return (
    <ThreatModelStudio
      uploadLimitMb={process.env.VERCEL === "1" ? 4 : 5}
      executionEnabled={analysisEnabled()}
    />
  );
}
