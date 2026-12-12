import { App } from "aws-cdk-lib";
import { FrontDoorStack } from "../lib/stack.ts";

// Synth only: this example is never deployed.
new FrontDoorStack(new App(), "FrontDoorExample", { env: { region: "ap-south-1" } });
