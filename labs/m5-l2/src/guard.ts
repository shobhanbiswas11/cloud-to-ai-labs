import { BedrockRuntimeClient, ApplyGuardrailCommand, type ApplyGuardrailCommandOutput } from "@aws-sdk/client-bedrock-runtime";

const client = new BedrockRuntimeClient({});

export type Verdict = { blocked: boolean; text: string; why: string[] };

// Run one text through the guardrail. No model call: you pay only for the guardrail's text units.
export async function guard(id: string, version: string, source: "INPUT" | "OUTPUT", text: string): Promise<Verdict> {
  const r = await client.send(new ApplyGuardrailCommand({
    guardrailIdentifier: id, guardrailVersion: version, source,
    content: [{ text: { text } }],
  }));
  const why = reasons(r);
  const out = r.outputs?.map((o) => o.text).join("") || text;
  // ANONYMIZED alone isn't a block: the masked text goes on
  const blocked = r.action === "GUARDRAIL_INTERVENED" && why.some((w) => !w.endsWith("ANONYMIZED"));
  return { blocked, text: out, why };
}

export function reasons(r: ApplyGuardrailCommandOutput): string[] {
  const why: string[] = [];
  for (const a of r.assessments ?? []) {
    for (const f of a.contentPolicy?.filters ?? []) if (f.action !== "NONE") why.push(`${f.type} ${f.action}`);
    for (const t of a.topicPolicy?.topics ?? []) why.push(`topic "${t.name}" ${t.action}`);
    for (const p of a.sensitiveInformationPolicy?.piiEntities ?? []) why.push(`${p.type} ${p.action}`);
    for (const w of a.wordPolicy?.managedWordLists ?? []) why.push(`profanity ${w.action}`);
  }
  return why;
}
