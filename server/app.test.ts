import { expect, it } from "vitest";
import { creerServeur } from "./app";

it("GET /healthz répond 200", async () => {
  const app = await creerServeur();
  const res = await app.inject("/healthz");
  expect(res.statusCode).toBe(200);
  await app.close();
});
