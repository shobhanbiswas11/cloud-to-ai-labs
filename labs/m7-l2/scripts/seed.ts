// npm run seed : puts three sample orders in the Orders table (two for c-42, one for c-7).
import { CloudFormationClient, DescribeStacksCommand } from "@aws-sdk/client-cloudformation";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, PutCommand } from "@aws-sdk/lib-dynamodb";

const region = process.env.AWS_REGION ?? "ap-south-1";
const stack = await new CloudFormationClient({ region }).send(new DescribeStacksCommand({ StackName: `CloudToAi-${process.env.STAGE ?? "dev"}` }));
const table = stack.Stacks![0].Outputs!.find((o) => o.OutputKey === "OrdersTable")!.OutputValue!;
const db = DynamoDBDocumentClient.from(new DynamoDBClient({ region }));
const orders = [
  { orderId: "A-1001", customerId: "c-42", status: "shipped", items: ["Trail backpack 30L"], placedAt: "2026-12-02", trackingUrl: "https://example.com/track/A-1001" },
  { orderId: "A-1002", customerId: "c-42", status: "delivered", items: ["Camp mug", "Headlamp"], placedAt: "2026-11-20", trackingUrl: "https://example.com/track/A-1002" },
  { orderId: "A-1003", customerId: "c-7", status: "packed", items: ["2-person tent"], placedAt: "2026-12-09", trackingUrl: null },
];
for (const o of orders) await db.send(new PutCommand({ TableName: table, Item: o }));
console.log(`seeded ${orders.length} orders into ${table}`);
