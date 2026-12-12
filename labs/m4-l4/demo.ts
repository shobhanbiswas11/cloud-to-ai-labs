import { scopeFor } from "./scope.ts";

console.log(JSON.stringify(scopeFor({ tenantId: "acme", userId: "u-42" }), null, 2));
try {
  scopeFor({ tenantId: "", userId: "u-42" });
} catch (e) {
  console.log("no tenant ->", (e as Error).message);
}
