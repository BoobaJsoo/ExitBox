import { db } from "../lib/db";
import { processDeadlines } from "../lib/buying";

processDeadlines(null).catch(error => {
  console.error("Deadline processing failed", error instanceof Error ? error.name : "UnknownError");
  process.exitCode = 1;
}).finally(() => db.$disconnect());
