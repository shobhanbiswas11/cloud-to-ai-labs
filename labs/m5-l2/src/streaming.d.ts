// Types for the globals the Node.js Lambda runtime gives streaming handlers.
import type { Writable } from "node:stream";
import type { APIGatewayProxyEventV2 } from "aws-lambda";

declare global {
  namespace awslambda {
    type ResponseStream = Writable & { setContentType(type: string): void };
    function streamifyResponse(
      handler: (event: APIGatewayProxyEventV2, stream: ResponseStream) => Promise<void>,
    ): unknown;
    namespace HttpResponseStream {
      function from(stream: ResponseStream, meta: { statusCode: number; headers?: Record<string, string> }): ResponseStream;
    }
  }
}
export {};
