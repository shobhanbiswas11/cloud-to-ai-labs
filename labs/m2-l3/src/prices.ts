// USD per 1 million tokens, Asia Pacific (Mumbai).
// Source: AWS Price List API (aws pricing get-products --service-code AmazonBedrock), checked 2026-12-11.
// Cross-region (apac.*) profiles are billed at the price of the region you call from.
export const PRICES: Record<string, { input: number; output: number }> = {
  "apac.amazon.nova-micro-v1:0": { input: 0.041, output: 0.164 },
  "apac.amazon.nova-lite-v1:0": { input: 0.071, output: 0.284 },
  "apac.amazon.nova-pro-v1:0": { input: 0.94, output: 3.76 },
};

export function costUsd(modelId: string, inputTokens: number, outputTokens: number): number {
  const p = PRICES[modelId];
  if (!p) throw new Error(`no price for ${modelId}: add it to src/prices.ts`);
  return (inputTokens * p.input + outputTokens * p.output) / 1_000_000;
}
