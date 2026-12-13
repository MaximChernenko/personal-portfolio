// The structured auth events (story 7.4; AD-14, AD-22): their fixed shapes,
// the outcome of each status, and that a line through the logging contract
// carries the request id and nothing else.
import Fastify from "fastify";
import { describe, expect, it } from "vitest";
import {
  AUTH_EVENTS,
  AUTH_OUTCOMES,
  authEventFields,
  logAuthEvent,
  outcomeOfStatus,
} from "./auth-events.js";
import { loggerOptions } from "./logging.js";

describe("auth event shapes", () => {
  it("the closed sets of events and outcomes", () => {
    expect(AUTH_EVENTS).toEqual([
      "auth.sign_in.password",
      "auth.sign_in.second_factor",
      "auth.sign_out",
      "auth.backup_code.used",
    ]);
    expect(AUTH_OUTCOMES).toEqual([
      "success",
      "refused",
      "throttled",
      "locked",
    ]);
  });

  it("carries event and outcome, and the method only when given", () => {
    expect(authEventFields("auth.sign_in.password", "refused")).toEqual({
      event: "auth.sign_in.password",
      outcome: "refused",
    });
    expect(
      authEventFields("auth.sign_in.second_factor", "locked", "totp"),
    ).toEqual({
      event: "auth.sign_in.second_factor",
      outcome: "locked",
      method: "totp",
    });
  });

  it.each([
    [200, undefined, "success"],
    [204, undefined, "success"],
    [401, undefined, "refused"],
    [403, undefined, "refused"],
    [409, undefined, "refused"],
    [415, undefined, "refused"],
    [422, undefined, "refused"],
    [500, undefined, "refused"],
    [429, undefined, "throttled"],
    [429, "throttled", "throttled"],
    [429, "locked", "locked"],
  ] as const)("status %i (%s) is %s", (status, throttle, outcome) => {
    expect(outcomeOfStatus(status, throttle)).toBe(outcome);
  });
});

describe("logAuthEvent", () => {
  it("writes one JSON line with the fields, the event as message and the request id", async () => {
    const lines: string[] = [];
    const app = Fastify({
      logger: loggerOptions({ write: (line) => void lines.push(line) }),
    });
    app.get("/", async (request) => {
      logAuthEvent(
        request.log,
        "auth.sign_in.second_factor",
        "success",
        "backup_code",
      );
      return {};
    });
    await app.inject("/");
    await app.close();
    const events = lines
      .map((line) => JSON.parse(line) as Record<string, unknown>)
      .filter((line) => typeof line.event === "string");
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      level: 30,
      msg: "auth.sign_in.second_factor",
      event: "auth.sign_in.second_factor",
      outcome: "success",
      method: "backup_code",
      reqId: expect.any(String) as string,
    });
    expect(Object.keys(events[0]).sort()).toEqual(
      [
        "event",
        "hostname",
        "level",
        "method",
        "msg",
        "outcome",
        "pid",
        "reqId",
        "time",
      ].sort(),
    );
  });
});
