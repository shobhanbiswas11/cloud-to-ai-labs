// A tiny streaming handler: writes three chunks, half a second apart.
export const handler = awslambda.streamifyResponse(async (event, responseStream) => {
  for (const word of ["one ", "two ", "three"]) {
    responseStream.write(word);
    await new Promise((r) => setTimeout(r, 500));
  }
  responseStream.end();
});
