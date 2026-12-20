// Writes the last seven days of WakaTime coding time between the WAKATIME markers in README.md.
// Languages and editors only: project names stay private.
import { readFile, writeFile } from "node:fs/promises";

type Entry = { name: string; percent: number; text: string };
type Stats = {
  is_up_to_date: boolean;
  human_readable_total: string;
  languages: Entry[];
  editors: Entry[];
};

const README = new URL("../../README.md", import.meta.url);
const START = "<!-- WAKATIME:START -->";
const END = "<!-- WAKATIME:END -->";
const ROWS = 5;
const BAR_WIDTH = 20;

const key = process.env["WAKATIME_API_KEY"];

if (!key) {
  console.log("WAKATIME_API_KEY is not set; README left as it is.");
  process.exit(0);
}

const response = await fetch("https://wakatime.com/api/v1/users/current/stats/last_7_days", {
  headers: { Authorization: `Basic ${Buffer.from(key).toString("base64")}` },
  signal: AbortSignal.timeout(30_000),
});

if (!response.ok) {
  throw new Error(`WakaTime answered ${response.status} ${response.statusText}`);
}

const { data } = (await response.json()) as { data: Stats };

// WakaTime computes these stats in the background; a stale answer would overwrite a good one.
if (!data.is_up_to_date) {
  console.log("WakaTime is still computing the stats; README left as it is.");
  process.exit(0);
}

const bar = (percent: number) => {
  const filled = Math.round((percent / 100) * BAR_WIDTH);
  return "█".repeat(filled) + "░".repeat(BAR_WIDTH - filled);
};

const table = (entries: Entry[]) => {
  const top = entries.filter((entry) => entry.name !== "Other").slice(0, ROWS);

  if (top.length === 0) {
    return "Nothing recorded.";
  }

  const width = Math.max(...top.map((entry) => entry.name.length));

  return top
    .map((entry) => {
      const percent = `${entry.percent.toFixed(1)}%`.padStart(6);
      return `${entry.name.padEnd(width)}  ${entry.text.padEnd(16)}${bar(entry.percent)}  ${percent}`;
    })
    .join("\n");
};

const section = [
  START,
  "",
  "### This week",
  "",
  "```text",
  `Last 7 days: ${data.human_readable_total}`,
  "",
  table(data.languages),
  "",
  table(data.editors),
  "```",
  "",
  END,
].join("\n");

const readme = await readFile(README, "utf8");
const start = readme.indexOf(START);
const end = readme.indexOf(END);

if (start === -1 || end < start) {
  throw new Error(`README.md needs ${START} and ${END}`);
}

const updated = readme.slice(0, start) + section + readme.slice(end + END.length);

if (updated !== readme) {
  await writeFile(README, updated);
  console.log("README.md updated.");
}
