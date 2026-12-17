import { Stack } from "aws-cdk-lib";
import { Construct } from "constructs";
import { CfnBudget } from "aws-cdk-lib/aws-budgets";

// Lab 9: the outer fence. A daily budget on Bedrock spend only, with an email at 50% and 100%.
// Budgets checks your bill a few times a day: it warns, it never stops anything. The token cap is the brake.
export class BedrockBudget extends Construct {
  readonly budgetName: string;
  constructor(scope: Construct, id: string, props: { dailyUsd: number; email: string }) {
    super(scope, id);
    this.budgetName = `${Stack.of(this).stackName}-bedrock-daily`;
    const alert = (threshold: number) => ({
      notification: { notificationType: "ACTUAL", comparisonOperator: "GREATER_THAN", threshold, thresholdType: "PERCENTAGE" },
      subscribers: [{ subscriptionType: "EMAIL", address: props.email }],
    });
    new CfnBudget(this, "Budget", {
      budget: {
        budgetName: this.budgetName,
        budgetType: "COST",
        timeUnit: "DAILY",
        budgetLimit: { amount: props.dailyUsd, unit: "USD" },
        costFilters: { Service: ["Amazon Bedrock"] },      // model calls only, not the rest of the account
      },
      notificationsWithSubscribers: [alert(50), alert(100)],
    });
  }
}
