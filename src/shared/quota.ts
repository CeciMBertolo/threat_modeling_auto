export const GROQ_QUOTA = {
  tokensPerCall: 6800,
  spacingMs: 75000,
  rollingDayTokens: 150000,
  rollingDayMs: 86400000,
};
export function groqOutputAllowance(estimatedInputTokens: number) {
  const output = Math.min(
    4000,
    GROQ_QUOTA.tokensPerCall - estimatedInputTokens,
  );
  if (output < 768)
    throw Error(
      "El contexto supera el perfil seguro de cuota. Reducí el documento o dividilo en sistemas más pequeños.",
    );
  return output;
}
