import { Stack } from "aws-cdk-lib";
import { IGrantable, PolicyStatement } from "aws-cdk-lib/aws-iam";

// Lab 3: let one function call one model, through one inference profile. Nothing else.
export function allowOneModel(fn: IGrantable, stack: Stack, profileId: string, modelId: string) {
  const profileArn = `arn:aws:bedrock:${stack.region}:${stack.account}:inference-profile/${profileId}`;
  const actions = ["bedrock:InvokeModel", "bedrock:InvokeModelWithResponseStream"];

  // 1. the inference profile you call
  fn.grantPrincipal.addToPrincipalPolicy(new PolicyStatement({ actions, resources: [profileArn] }));

  // 2. the model behind it, in any region the profile routes to, but only when the call comes through that profile
  fn.grantPrincipal.addToPrincipalPolicy(new PolicyStatement({
    actions,
    resources: [`arn:aws:bedrock:*::foundation-model/${modelId}`],
    conditions: { StringEquals: { "bedrock:InferenceProfileArn": profileArn } },
  }));
  return profileArn;
}
