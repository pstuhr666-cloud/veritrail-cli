// Imported first by the command-line program: an old Node.js gets one clear line instead of a crash further in.
// Uses only what old versions understand. Keep the number in step with "engines" in package.json (a test checks it).
export const MIN_NODE = 20;

/** What to tell the user, or null when this Node.js is new enough. */
export function tooOld(version) {
  return parseInt(version, 10) >= MIN_NODE ? null
    : "Veritrail needs Node.js " + MIN_NODE + " or newer. You have " + version + ". Get a newer version at https://nodejs.org, or run: nvm install --lts";
}

const problem = tooOld(process.versions.node);
if (problem) {
  console.error(problem);
  // 2: could not run (1 means findings). In an editor hook 2 would block the assistant, so there it is 1: shown, not blocking.
  process.exit(process.argv.includes("--hook") ? 1 : 2);
}
