// What one chat request costs on each model, and 10,000 of them.
// Prices: USD per 1 million tokens, Asia Pacific (Mumbai),
// AWS Price List API, pulled 2026-12-11.
const PRICES = {
  "Nova Micro":         { input: 0.041, output: 0.164 },
  "Nova Lite":          { input: 0.071, output: 0.284 },
  "Nova Pro":           { input: 0.94,  output: 3.76 },
  "Claude Haiku 4.5":   { input: 1.10,  output: 5.50 },
  "Claude Sonnet 4.6*": { input: 3.00,  output: 15.00 },
};

const inputTokens = 1000;  // question + instructions + a bit of history
const outputTokens = 300;  // a short answer

for (const [model, p] of Object.entries(PRICES)) {
  const one = (inputTokens * p.input + outputTokens * p.output) / 1_000_000;
  console.log(`${model.padEnd(20)} $${one.toFixed(6)} per request   $${(one * 10_000).toFixed(2)} per 10,000`);
}
console.log("* global cross-Region price");
