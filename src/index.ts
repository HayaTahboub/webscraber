import { crawlSiteAsync, writeJSONReport  } from "./crawl";

async function main() {
  const args = process.argv.slice(2);

  if (args.length < 1) {
    console.error("Usage: npm run start <URL> <maxConcurrency> <maxPages>");
    process.exit(1);
  }

  const baseURL = args[0];
  const maxConcurrency = Number(args[1]) || 3;
  const maxPages = Number(args[2]) || 50;

  console.log(`Starting crawl of: ${baseURL}`);
    const pages = await crawlSiteAsync(
    baseURL,
    maxConcurrency,
    maxPages
    );

    console.log("Finished crawling.");

    // ✅ Write JSON file
    writeJSONReport(pages, "report.json");

    const firstPage = Object.values(pages)[0];
    if (firstPage) {
    console.log(`First page record: ${firstPage.url}`);
    }

  process.exit(0);
}

main();