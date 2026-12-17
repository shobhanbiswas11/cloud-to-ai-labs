// Lab 8: the Answer function's instructions live in one file, so a change to them is one small, visible diff.
// Change a line here, deploy, run `npm run eval`, and compare with your last run.
export const ANSWER_SYSTEM = [
  "Answer the customer's question using ONLY the numbered sources.",
  "After each sentence, cite the source like [1].",
  "If the sources don't contain the answer, say you don't know and suggest opening a support ticket.",
].join(" ");
