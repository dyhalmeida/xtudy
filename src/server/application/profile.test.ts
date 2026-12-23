import { afterAll, describe, expect, inject, it } from "vitest";
import { connectDatabase } from "@/server/db/client";
import { registerLearner } from "../../../tests/helpers/learners";
import { createApplication } from "./application";
import { LearnerNotFoundError } from "./learner";

const connection = connectDatabase(inject("databaseUrl"));
const app = createApplication(connection.db);

afterAll(() => connection.close());

describe("readProfile", () => {
  it("returns the name and GitHub login of the Learner who asks", async () => {
    const ana = await registerLearner(connection.db, {
      name: "Ana Souza",
      githubLogin: "ana-souza",
    });
    const bruno = await registerLearner(connection.db, {
      name: "Bruno Lima",
      githubLogin: "bruno-lima",
    });
    const now = new Date("2026-12-23T15:00:00Z");

    const anaProfile = await app.readProfile(ana, now);
    const brunoProfile = await app.readProfile(bruno, now);

    expect(anaProfile).toMatchObject({
      name: "Ana Souza",
      githubLogin: "ana-souza",
    });
    expect(brunoProfile).toMatchObject({
      name: "Bruno Lima",
      githubLogin: "bruno-lima",
    });
  });

  it("dates today by the São Paulo calendar, which turns at midnight local time", async () => {
    const learner = await registerLearner(connection.db);

    const beforeMidnight = await app.readProfile(
      learner,
      new Date("2026-12-24T02:59:59Z"),
    );
    const atMidnight = await app.readProfile(
      learner,
      new Date("2026-12-24T03:00:00Z"),
    );

    expect(beforeMidnight.today).toBe("2026-12-23");
    expect(atMidnight.today).toBe("2026-12-24");
  });

  it("refuses a Learner who is not registered", async () => {
    await expect(
      app.readProfile({ id: "unknown-learner" }, new Date()),
    ).rejects.toThrow(LearnerNotFoundError);
  });
});
