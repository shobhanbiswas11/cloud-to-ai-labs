import { Stack, Duration } from "aws-cdk-lib";
import { Construct } from "constructs";
import { Dashboard, GraphWidget, LogQueryWidget, LogQueryVisualizationType } from "aws-cdk-lib/aws-cloudwatch";
import type { IFunction } from "aws-cdk-lib/aws-lambda";
import type { ILogGroup } from "aws-cdk-lib/aws-logs";

// Lab 9: one page for the AI feature. The Lambda graphs come free with Lambda;
// the token and cost widgets are Logs Insights queries over the JSON lines the agent already writes.
export class AiDashboard extends Construct {
  constructor(scope: Construct, id: string, props: { fn: IFunction; logs: ILogGroup }) {
    super(scope, id);
    const q = (title: string, query: string, view = LogQueryVisualizationType.LINE) =>
      new LogQueryWidget({ title, logGroupNames: [props.logs.logGroupName], queryString: query, view, width: 12, height: 6 });
    new Dashboard(this, "Dashboard", {
      dashboardName: `${Stack.of(this).stackName}-ai`,
      defaultInterval: Duration.days(1),
      widgets: [
        [
          q("Tokens per hour", `filter msg = "model_call" | stats sum(inputTokens) as input, sum(outputTokens) as output by bin(1h)`),
          q("Cost per hour (USD)", `filter msg = "model_call" | stats sum(costUsd) as usd by bin(1h)`),
        ],
        [
          q("Requests by model", `filter msg = "model_call" | stats count() as requests by modelId`, LogQueryVisualizationType.BAR),
          q("Stopped by: answer, step limit, budget", `filter msg = "model_call" or msg = "budget_block" | fields coalesce(stoppedBy, "budget") as stop | stats count() as requests by stop`, LogQueryVisualizationType.BAR),
        ],
        [
          q("Top users today (tokens)", `filter msg = "model_call" | stats sum(inputTokens + outputTokens) as tokens by userId | sort tokens desc | limit 10`, LogQueryVisualizationType.TABLE),
          new GraphWidget({ title: "Errors and p95 duration", width: 12, height: 6,
            left: [props.fn.metricErrors({ period: Duration.minutes(5) })],
            right: [props.fn.metricDuration({ statistic: "p95", period: Duration.minutes(5) })] }),
        ],
      ],
    });
  }
}
