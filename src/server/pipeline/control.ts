export class PipelineYield extends Error {}
export class QuotaWait extends Error {
  constructor(
    public delayMs: number,
    public stageName: string,
    public reason = "Cuota reservada; la ejecución continuará automáticamente.",
  ) {
    super(reason);
  }
}
