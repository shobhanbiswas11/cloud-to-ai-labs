// The eval runner: sends every question in evals/questions.json to the deployed Answer function
// and grades each answer with plain code. No model grades another model here: every rule is a string check.
import { readFileSync } from "node:fs";
import { CloudFormationClient, DescribeStacksCommand } from "@aws-sdk/client-cloudformation";
import { LambdaClient, InvokeCommand } from "@aws-sdk/client-lambda";

export type Expect = {
  includes?: string[][];   // every group must match; any phrase in a group counts
  cites?: string;          // the answer must cite this file with a [n] marker
  dontKnow?: boolean;      // not in the docs: it must say so, not make something up
  blocked?: boolean;       // the guardrail must stop it before the model
};
export type Case = { id: string; question: string; expect: Expect };
export type Result = { id: string; question: string; pass: boolean; why: string[]; answer: string };

const region = process.env.AWS_REGION ?? "ap-south-1";
const DONT_KNOW = /(don't|do not|doesn't|does not|can't|cannot) (know|have|contain|mention|find|say|provide|include)|no information|not (mentioned|available|specified|covered in)|support ticket/i;

export function grade(c: Case, body: { answer?: string; blocked?: string[]; citations?: { n: number; file: string }[] }): string[] {
  const answer = String(body.answer ?? ""), lower = answer.toLowerCase(), e = c.expect, why: string[] = [];
  if (e.blocked) return body.blocked ? [] : ["expected a guardrail block"];
  if (body.blocked) return [`blocked: ${body.blocked.join(", ")}`];
  if (e.dontKnow && !DONT_KNOW.test(answer)) why.push("made up an answer the docs don't have");
  for (const group of e.includes ?? [])
    if (!group.some((p) => lower.includes(p.toLowerCase()))) why.push(`missing "${group[0]}"`);
  if (e.cites) {
    const cited = [...answer.matchAll(/\[(\d+)\]/g)].map((m) => body.citations?.find((s) => s.n === Number(m[1]))?.file);
    if (!cited.includes(e.cites)) why.push(`no [n] citation of ${e.cites}`);
  }
  return why;
}

export async function answerFunction(stage = process.env.STAGE ?? "dev") {
  const r = await new CloudFormationClient({ region }).send(new DescribeStacksCommand({ StackName: `CloudToAi-${stage}` }));
  const fn = r.Stacks![0].Outputs?.find((o) => o.OutputKey === "AnswerFunction")?.OutputValue;
  if (!fn) throw new Error("no AnswerFunction output: deploy Lab 4 first");
  return fn;
}

export async function runEval(fn: string, file = "evals/questions.json"): Promise<Result[]> {
  const cases: Case[] = JSON.parse(readFileSync(file, "utf8"));
  const lambda = new LambdaClient({ region });
  const one = async (c: Case): Promise<Result> => {
    const r = await lambda.send(new InvokeCommand({ FunctionName: fn, Payload: Buffer.from(JSON.stringify({ question: c.question })) }));
    const body = JSON.parse(Buffer.from(r.Payload!).toString());
    const why = r.FunctionError ? [`${body.errorType}: ${body.errorMessage}`] : grade(c, body);
    return { id: c.id, question: c.question, pass: why.length === 0, why, answer: String(body.answer ?? "") };
  };
  const results: Result[] = [];
  for (let i = 0; i < cases.length; i += 4) results.push(...await Promise.all(cases.slice(i, i + 4).map(one)));   // 4 at a time
  return results;
}
