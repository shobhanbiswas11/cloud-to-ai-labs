// Turn a RetrieveAndGenerate response into an answer with numbered sources.
// sample-response.json is hand-written in the documented response shape
// (not real model output). Lab 4 prints a real one.
import { readFileSync } from "node:fs";

type Ref = { content: { text: string }; location: { s3Location: { uri: string } } };
type Citation = { generatedResponsePart: { textResponsePart: { text: string } }; retrievedReferences: Ref[] };
const res: { output: { text: string }; citations: Citation[] } =
  JSON.parse(readFileSync("sample-response.json", "utf8"));

const sources: string[] = [];
let answer = "";
for (const c of res.citations) {
  const nums = c.retrievedReferences.map((r) => {
    const uri = r.location.s3Location.uri;
    if (!sources.includes(uri)) sources.push(uri);
    return sources.indexOf(uri) + 1;
  });
  answer += c.generatedResponsePart.textResponsePart.text + nums.map((n) => ` [${n}]`).join("") + " ";
}
console.log(answer.trim() + "\n");
sources.forEach((s, i) => console.log(`[${i + 1}] ${s}`));
