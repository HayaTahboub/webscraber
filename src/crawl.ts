import { JSDOM } from "jsdom";
import * as fs from "fs";
import * as path from "path";
import pLimit from "p-limit";

export type ExtractedPageData = {
  url: string;
  heading: string;
  first_paragraph: string;
  outgoing_links: string[];
  image_urls: string[];
};

export function getHeadingFromHTML(html: string): string {
  try {
    const dom = new JSDOM(html, {
      runScripts: "outside-only", // disables JS execution
      pretendToBeVisual: false,
    });
    const document = dom.window.document;
    const h1 = document.querySelector("h1");
    if (h1) return h1.textContent?.trim() || "";
    const h2 = document.querySelector("h2");
    return h2?.textContent?.trim() || "";
  } catch {
    return "";
  }
}

export function getFirstParagraphFromHTML(html: string): string {
  try {
    const dom = new JSDOM(html, {
      runScripts: "outside-only",
      pretendToBeVisual: false,
    });
    const document = dom.window.document;
    const main = document.querySelector("main");
    if (main) {
      const p = main.querySelector("p");
      return p?.textContent?.trim() || "";
    }
    const firstP = document.querySelector("p");
    return firstP?.textContent?.trim() || "";
  } catch {
    return "";
  }
}

export function getURLsFromHTML(html: string, baseURL: string): string[] {
  try {
    const dom = new JSDOM(html, {
      runScripts: "outside-only",
      pretendToBeVisual: false,
    });
    const document = dom.window.document;
    const anchors = document.querySelectorAll("a");
    const urls: string[] = [];
    for (const a of anchors) {
      const href = a.getAttribute("href");
      if (!href) continue;
      try {
        urls.push(new URL(href, baseURL).href);
      } catch {}
    }
    return urls;
  } catch {
    return [];
  }
}

export function getImagesFromHTML(html: string, baseURL: string): string[] {
  try {
    const dom = new JSDOM(html, {
      runScripts: "outside-only",
      pretendToBeVisual: false,
    });
    const document = dom.window.document;
    const images = document.querySelectorAll("img");
    const urls: string[] = [];
    for (const img of images) {
      const src = img.getAttribute("src");
      if (!src) continue;
      try {
        urls.push(new URL(src, baseURL).href);
      } catch {}
    }
    return urls;
  } catch {
    return [];
  }
}

export function normalizeURL(url: string): string {
  const normalizedURL = new URL(url);
  normalizedURL.hostname = normalizedURL.hostname.toLowerCase();

  if (normalizedURL.pathname.endsWith("/")) {
    normalizedURL.pathname = normalizedURL.pathname.slice(0, -1);
  }
  return normalizedURL.hostname + normalizedURL.pathname;
}

export function extractPageData(
  html: string,
  pageURL: string
): ExtractedPageData {
  return {
    url: pageURL,
    heading: getHeadingFromHTML(html),
    first_paragraph: getFirstParagraphFromHTML(html),
    outgoing_links: getURLsFromHTML(html, pageURL),
    image_urls: getImagesFromHTML(html, pageURL),
  };
}

export async function getHTML(url: string): Promise<string | null> {
  try {
    const response = await fetch(url, {
      headers: {
        "User-Agent": "BootCrawler/1.0",
      },
    });

    if (response.status >= 400) {
      console.error(`Error: ${response.status} on ${url}`);
      return null;
    }

    const contentType = response.headers.get("content-type");
    if (!contentType || !contentType.includes("text/html")) {
      console.error(`Non-HTML content at ${url}`);
      return null;
    }

    return await response.text();
  } catch (err) {
    console.error(`Failed to fetch ${url}`, err);
    return null;
  }
}

export async function crawlPage(
  baseURL: string,
  currentURL: string = baseURL,
  pages: Record<string, number> = {}
): Promise<Record<string, number>> {

  const base = new URL(baseURL);
  const current = new URL(currentURL);

  // 1️⃣ Stay on same domain
  if (base.hostname !== current.hostname) {
    return pages;
  }

  const normalizedURL = normalizeURL(currentURL);

  // 2️⃣ Already seen?
  if (pages[normalizedURL] > 0) {
    pages[normalizedURL]++;
    return pages;
  }

  // 3️⃣ First visit
  pages[normalizedURL] = 1;

  console.log(`Crawling: ${currentURL}`);

  // 4️⃣ Fetch HTML
  const html = await getHTML(currentURL);
  if (!html) {
    return pages;
  }

  // 5️⃣ Extract URLs
  const nextURLs = getURLsFromHTML(html, baseURL);

  // 6️⃣ Recursively crawl
  for (const nextURL of nextURLs) {
    pages = await crawlPage(baseURL, nextURL, pages);
  }

  return pages;
}

export class ConcurrentCrawler {
  private baseURL: string;
  private pages: Record<string, ExtractedPageData> = {};
  private limit: <T>(fn: () => Promise<T>) => Promise<T>;

  private maxPages: number;
  private shouldStop: boolean = false;
  private allTasks: Set<Promise<void>> = new Set();

  constructor(
    baseURL: string,
    maxConcurrency: number = 3,
    maxPages: number = 50
  ) {
    this.baseURL = baseURL;
    this.limit = pLimit(maxConcurrency);
    this.maxPages = maxPages;
  }

  // ✅ Check if we should visit page
  private shouldVisit(normalizedURL: string): boolean {
    if (this.shouldStop) return false;

    if (this.pages[normalizedURL]) return false;

    if (Object.keys(this.pages).length >= this.maxPages) {
      this.shouldStop = true;
      console.log("Reached maximum number of pages to crawl.");
      return false;
    }

    return true;
  }

  // ✅ Concurrency-limited fetch
  private async getHTML(currentURL: string): Promise<string | null> {
    return this.limit(async () => {
      try {
        const res = await fetch(currentURL, {
          headers: { "User-Agent": "BootCrawler/1.0" },
        });

        if (res.status >= 400) return null;

        const contentType = res.headers.get("content-type");
        if (!contentType || !contentType.includes("text/html")) {
          return null;
        }

        return await res.text();
      } catch {
        return null;
      }
    });
  }

  // ✅ Recursive crawl
  private async crawlPage(currentURL: string): Promise<void> {
    if (this.shouldStop) return;

    const base = new URL(this.baseURL);
    const current = new URL(currentURL);

    // stay on same domain
    if (base.hostname !== current.hostname) return;

    const normalizedURL = normalizeURL(currentURL);

    if (!this.shouldVisit(normalizedURL)) return;

    console.log(`Crawling: ${currentURL}`);

    const html = await this.getHTML(currentURL);
    if (!html) return;

    // ✅ Extract full page data
    const data = extractPageData(html, currentURL);

    // ✅ Save page data
    this.pages[normalizedURL] = data;

    // ✅ Recurse using outgoing_links
    for (const nextURL of data.outgoing_links) {
      if (this.shouldStop) break;

      const task = this.crawlPage(nextURL);
      this.allTasks.add(task);

      task.finally(() => {
        this.allTasks.delete(task);
      });
    }
  }

  public async crawl(): Promise<Record<string, ExtractedPageData>> {
    const firstTask = this.crawlPage(this.baseURL);
    this.allTasks.add(firstTask);

    firstTask.finally(() => {
      this.allTasks.delete(firstTask);
    });

    await Promise.all(this.allTasks);

    return this.pages;
  }
}

export async function crawlSiteAsync(
  baseURL: string,
  maxConcurrency: number,
  maxPages: number
): Promise<Record<string, ExtractedPageData>> {
  const crawler = new ConcurrentCrawler(
    baseURL,
    maxConcurrency,
    maxPages
  );

  return await crawler.crawl();
}

export function writeJSONReport(
  pageData: Record<string, ExtractedPageData>,
  filename = "report.json",
): void {
  // 1️⃣ Convert object → array and sort by URL
  const sorted = Object.values(pageData).sort((a, b) =>
    a.url.localeCompare(b.url)
  );

  // 2️⃣ Convert to formatted JSON (2-space indentation)
  const json = JSON.stringify(sorted, null, 2);

  // 3️⃣ Resolve full path
  const filePath = path.resolve(process.cwd(), filename);

  // 4️⃣ Write file synchronously
  fs.writeFileSync(filePath, json);
}