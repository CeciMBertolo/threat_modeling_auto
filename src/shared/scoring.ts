import type { Threat } from "./schemas";
export function score(threat: Threat) {
  const total =
    Math.round(
      (Object.values(threat.dread).reduce((a, b) => a + b, 0) / 5) * 10,
    ) / 10;
  return {
    total,
    priority:
      total >= 8
        ? "critical"
        : total >= 6
          ? "high"
          : total >= 4
            ? "medium"
            : "low",
  };
}
