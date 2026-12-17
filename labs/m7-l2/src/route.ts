// Lab 9: the cheap model by default, the bigger one only when the question needs it.
// The rule is deliberately plain. Your eval set (Lab 8) is how you decide where the line goes.
export const SMALL = "apac.amazon.nova-micro-v1:0";
export const BIG = "apac.amazon.nova-lite-v1:0";

export function pickModel(message: string): { modelId: string; why: string } {
  const orders = new Set(message.match(/A-\d{4}/g) ?? []).size;
  if (orders >= 2) return { modelId: BIG, why: `${orders} orders in one question` };
  if (message.length > 500) return { modelId: BIG, why: "long message" };
  return { modelId: SMALL, why: "default" };
}
