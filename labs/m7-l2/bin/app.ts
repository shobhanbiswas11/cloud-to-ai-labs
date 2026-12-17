import { App } from "aws-cdk-lib";
import { RetentionDays } from "aws-cdk-lib/aws-logs";
import { CloudToAiStack, type StageConfig } from "../lib/stack.ts";

// Lab 10: one stack class, one config per stage. Everything that differs between dev and prod is in this table.
const stages: Record<string, StageConfig> = {
  dev:  { dailyTokens: 20_000, dailyUsd: 1, logRetention: RetentionDays.ONE_WEEK,  keepData: false, invocationLogging: false, webOrigin: "http://localhost:5173" },
  prod: { dailyTokens: 50_000, dailyUsd: 5, logRetention: RetentionDays.ONE_MONTH, keepData: true,  invocationLogging: true,  webOrigin: "https://app.example.com" },
};

const app = new App();
for (const [stage, config] of Object.entries(stages)) {
  new CloudToAiStack(app, `CloudToAi-${stage}`, { stage, config, env: { region: process.env.AWS_REGION ?? "ap-south-1" } });
}
