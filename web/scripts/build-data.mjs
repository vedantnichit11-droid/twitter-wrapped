// Builds the client-side dataset: strips fields the UI never reads and writes
// one minified JSON file that the page fetches after first paint. Keeping the
// tweets out of the HTML/RSC payload is what makes the page shell small.
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const live = path.join(root, "src", "data", "wrapped_2026.json");
const sample = path.join(root, "src", "data", "wrapped_2026.sample.json");
const outDir = path.join(root, "public", "data");
const outFile = path.join(outDir, "wrapped.json");

function isWrapped(value) {
  return (
    !!value &&
    typeof value === "object" &&
    !!value.meta &&
    typeof value.meta.year === "number" &&
    Array.isArray(value.tweets) &&
    value.tweets.every((t) => t && typeof t.id === "string" && typeof t.text === "string")
  );
}

function read(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

const raw = read(live);
const data = isWrapped(raw) ? raw : read(sample);
if (!isWrapped(data)) throw new Error("No valid wrapped dataset to export");

// Authors whose posts are excluded from the published dataset.
const EXCLUDED_HANDLES = new Set(["vanilbbeber", "bachabazi69"]);
const handleOf = (tweet) => (tweet.author?.handle ?? "").replace(/^@/, "").toLowerCase();

const excluded = data.tweets.filter((tweet) => EXCLUDED_HANDLES.has(handleOf(tweet)));
if (excluded.length) {
  data.tweets = data.tweets.filter((tweet) => !EXCLUDED_HANDLES.has(handleOf(tweet)));
  console.log(`data: dropped ${excluded.length} post(s) from excluded authors`);
}

function trimAuthor(author) {
  if (!author) return author;
  const { name, handle, avatar_url } = author;
  return { name, handle, avatar_url: avatar_url ?? null };
}

for (const tweet of data.tweets) {
  tweet.author = trimAuthor(tweet.author);
  delete tweet.language;
  if (tweet.metrics) delete tweet.metrics.views;

  if (tweet.quoted_tweet) {
    tweet.quoted_tweet.author = trimAuthor(tweet.quoted_tweet.author);
    delete tweet.quoted_tweet.created_at;
  }
  if (tweet.ratio_reply) {
    tweet.ratio_reply.author = trimAuthor(tweet.ratio_reply.author);
    delete tweet.ratio_reply.created_at;
  }
}

fs.mkdirSync(outDir, { recursive: true });
const json = JSON.stringify(data);
fs.writeFileSync(outFile, json);
console.log(
  `data: wrote ${data.tweets.length} tweets -> public/data/wrapped.json (${(
    Buffer.byteLength(json) / 1024 / 1024
  ).toFixed(2)} MB)`,
);
