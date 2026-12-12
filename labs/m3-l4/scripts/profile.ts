// npm run profile : where can the inference profile send your call?
import { BedrockClient, GetInferenceProfileCommand } from "@aws-sdk/client-bedrock";
const id = process.argv[2] ?? "apac.amazon.nova-micro-v1:0";
const r = await new BedrockClient({ region: process.env.AWS_REGION ?? "ap-south-1" })
  .send(new GetInferenceProfileCommand({ inferenceProfileIdentifier: id }));
for (const m of r.models ?? []) console.log(m.modelArn);
