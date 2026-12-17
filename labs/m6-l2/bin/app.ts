import { App } from "aws-cdk-lib";
import { CloudToAiStack } from "../lib/stack.ts";

const app = new App();
new CloudToAiStack(app, "CloudToAi-dev", {
  env: { region: process.env.AWS_REGION ?? "ap-south-1" },
});
