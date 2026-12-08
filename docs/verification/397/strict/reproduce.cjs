const { mkdir, readFile, writeFile } = require("node:fs/promises");
const { createRequire } = require("node:module");
const { resolve } = require("node:path");

async function main() {
  const [nextPackage, outputArg, jobsArg] = process.argv.slice(2);
  if (!jobsArg) throw new Error("Usage: node reproduce.cjs <Next package> <output> <jobs JSON file or array>");
  const requireNext = createRequire(resolve(nextPackage, "package.json"));
  const { chromium } = requireNext("playwright");
  const output = resolve(outputArg);
  await mkdir(output, { recursive: true });
  const fixture = JSON.parse(await readFile(resolve(__dirname, "fixture.json"), "utf8"));
  const source = await readFile(resolve(__dirname, "capture.cjs"), "utf8");
  const jobs = JSON.parse(jobsArg.trimStart().startsWith("[") ? jobsArg : await readFile(jobsArg, "utf8"));
  const capture = new Function("AUDIT_FIXTURE", "AUDIT_JOBS", "AUDIT_OUTPUT", "return (" + source + ")")(
    fixture, jobs, output,
  );
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const result = await capture(page);
    result.implementation = process.env.AUDIT_NEXT_SHA ?? null;
    result.reference = "5db3b4e6ec1b4429e835b3cae37cfea574e3b990";
    result.platform = `${process.platform}-${process.arch}`;
    result.node = process.versions.node;
    await writeFile(resolve(output, "measurements.json"), JSON.stringify(result, null, 2) + "\n");
    if (result.runs.some(run => run.error || run.unexpected.length)) process.exitCode = 1;
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
