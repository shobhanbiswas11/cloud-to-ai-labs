import { Stack } from "aws-cdk-lib";
import { Construct } from "constructs";
import { CfnGuardrail, CfnGuardrailVersion } from "aws-cdk-lib/aws-bedrock";

// Lab 5: one guardrail for the support assistant.
export class SupportGuardrail extends Construct {
  readonly guardrailId: string;
  readonly guardrailArn: string;
  readonly version: string;

  constructor(scope: Construct, id: string) {
    super(scope, id);
    const { region, account } = Stack.of(this);
    const g = new CfnGuardrail(this, "Guardrail", {
      name: `cloud-to-ai-support-${Stack.of(this).stackName}`,   // Lab 10: names are unique per region, so one per stage
      blockedInputMessaging: "Sorry, I can't help with that. You can open a support ticket and a person will reply.",
      blockedOutputsMessaging: "Sorry, I can't share that answer. You can open a support ticket and a person will reply.",

      // Standard tier: better at other languages and tricks. It needs cross-Region guardrail inference.
      crossRegionConfig: { guardrailProfileArn: `arn:aws:bedrock:${region}:${account}:guardrail-profile/apac.guardrail.v1:0` },

      // 1. attacks on the prompt, and harmful content
      contentPolicyConfig: {
        contentFiltersTierConfig: { tierName: "STANDARD" },
        filtersConfig: [
          { type: "PROMPT_ATTACK", inputStrength: "HIGH", outputStrength: "NONE" },   // input only
          { type: "HATE", inputStrength: "MEDIUM", outputStrength: "MEDIUM" },
          { type: "INSULTS", inputStrength: "MEDIUM", outputStrength: "MEDIUM" },
          { type: "SEXUAL", inputStrength: "MEDIUM", outputStrength: "MEDIUM" },
          { type: "VIOLENCE", inputStrength: "MEDIUM", outputStrength: "MEDIUM" },
          { type: "MISCONDUCT", inputStrength: "MEDIUM", outputStrength: "MEDIUM" },
        ],
      },
      // 2. a topic this assistant must never get into
      topicPolicyConfig: {
        topicsTierConfig: { tierName: "STANDARD" },
        topicsConfig: [{
          name: "Discounts and price matching",
          type: "DENY",
          definition: "Requests for discount codes, coupons, special prices, price matching, or promises about future prices.",
          examples: ["Give me a discount code", "Can you match the price on another site?", "Will this be cheaper next week?"],
        }],
      },
      // 3. personal data: hide some, block some
      sensitiveInformationPolicyConfig: {
        piiEntitiesConfig: [
          // "action" alone masks answers only; inputAction masks the user's question too
          { type: "EMAIL", action: "ANONYMIZE", inputAction: "ANONYMIZE", outputAction: "ANONYMIZE" },
          { type: "PHONE", action: "ANONYMIZE", inputAction: "ANONYMIZE", outputAction: "ANONYMIZE" },
          { type: "CREDIT_DEBIT_CARD_NUMBER", action: "BLOCK" },
          { type: "AWS_ACCESS_KEY", action: "BLOCK" },
        ],
      },
      // 4. free: a managed profanity list
      wordPolicyConfig: { managedWordListsConfig: [{ type: "PROFANITY" }] },
    });

    // a fixed version: the Lambda uses v1, so edits to the draft don't change production
    const v = new CfnGuardrailVersion(this, "V1", { guardrailIdentifier: g.attrGuardrailId, description: "lab 5, standard tier" });   // a new description = a new version
    this.guardrailId = g.attrGuardrailId;
    this.guardrailArn = g.attrGuardrailArn;
    this.version = v.attrVersion;
  }
}
