import { describe, it, test, expect } from "vitest";
import { normalizeURL, getHeadingFromHTML, getFirstParagraphFromHTML, getImagesFromHTML, getURLsFromHTML, extractPageData } from "./crawl";

describe("normalizeURL", () => {
  it("removes protocol https", () => {
    const input = "https://www.boot.dev/blog/path/";
    const actual = normalizeURL(input);
    const expected = "www.boot.dev/blog/path";
    expect(actual).toBe(expected);
  });

  it("removes protocol http", () => {
    const input = "http://www.boot.dev/blog/path/";
    const actual = normalizeURL(input);
    const expected = "www.boot.dev/blog/path";
    expect(actual).toBe(expected);
  });

  it("removes trailing slash", () => {
    const input = "https://www.boot.dev/blog/path/";
    const actual = normalizeURL(input);
    const expected = "www.boot.dev/blog/path";
    expect(actual).toBe(expected);
  });

  it("keeps path without trailing slash", () => {
    const input = "https://www.boot.dev/blog/path";
    const actual = normalizeURL(input);
    const expected = "www.boot.dev/blog/path";
    expect(actual).toBe(expected);
  });

  it("normalizes uppercase host", () => {
    const input = "https://WWW.BOOT.DEV/blog/path/";
    const actual = normalizeURL(input);
    const expected = "www.boot.dev/blog/path";
    expect(actual).toBe(expected);
  });
});



describe("getHeadingFromHTML", () => {
  test("returns h1 text if present", () => {
    const input = `<html><body><h1>Test Title</h1></body></html>`;
    const actual = getHeadingFromHTML(input);
    expect(actual).toEqual("Test Title");
  });

  test("falls back to h2 if no h1", () => {
    const input = `<html><body><h2>Fallback Title</h2></body></html>`;
    const actual = getHeadingFromHTML(input);
    expect(actual).toEqual("Fallback Title");
  });

  test("returns empty string if no h1 or h2", () => {
    const input = `<html><body><p>No headings</p></body></html>`;
    const actual = getHeadingFromHTML(input);
    expect(actual).toEqual("");
  });
});


describe("getFirstParagraphFromHTML", () => {
  test("returns first paragraph inside main if present", () => {
    const input = `
      <html><body>
        <p>Outside paragraph.</p>
        <main>
          <p>Main paragraph.</p>
        </main>
      </body></html>
    `;
    const actual = getFirstParagraphFromHTML(input);
    expect(actual).toEqual("Main paragraph.");
  });

  test("falls back to first p if no main", () => {
    const input = `
      <html><body>
        <p>First paragraph.</p>
        <p>Second paragraph.</p>
      </body></html>
    `;
    const actual = getFirstParagraphFromHTML(input);
    expect(actual).toEqual("First paragraph.");
  });

  test("returns empty string if no p tag exists", () => {
    const input = `<html><body><div>No paragraph</div></body></html>`;
    const actual = getFirstParagraphFromHTML(input);
    expect(actual).toEqual("");
  });
});


describe("getURLsFromHTML", () => {
  test("absolute URL", () => {
    const baseURL = "https://crawler-test.com";
    const html = `
      <html><body>
        <a href="https://crawler-test.com/path/one">Link</a>
      </body></html>
    `;

    const actual = getURLsFromHTML(html, baseURL);
    const expected = ["https://crawler-test.com/path/one"];

    expect(actual).toEqual(expected);
  });

  test("relative URL converted to absolute", () => {
    const baseURL = "https://crawler-test.com";
    const html = `
      <html><body>
        <a href="/path/two">Link</a>
      </body></html>
    `;

    const actual = getURLsFromHTML(html, baseURL);
    const expected = ["https://crawler-test.com/path/two"];

    expect(actual).toEqual(expected);
  });

  test("multiple links", () => {
    const baseURL = "https://crawler-test.com";
    const html = `
      <html><body>
        <a href="/one">One</a>
        <a href="/two">Two</a>
      </body></html>
    `;

    const actual = getURLsFromHTML(html, baseURL);
    const expected = [
      "https://crawler-test.com/one",
      "https://crawler-test.com/two",
    ];

    expect(actual).toEqual(expected);
  });

  test("ignores anchor without href", () => {
    const baseURL = "https://crawler-test.com";
    const html = `
      <html><body>
        <a>No link</a>
      </body></html>
    `;

    const actual = getURLsFromHTML(html, baseURL);
    const expected: string[] = [];

    expect(actual).toEqual(expected);
  });
});


describe("getImagesFromHTML", () => {
  test("absolute image URL", () => {
    const baseURL = "https://crawler-test.com";
    const html = `
      <html><body>
        <img src="https://crawler-test.com/logo.png" />
      </body></html>
    `;

    const actual = getImagesFromHTML(html, baseURL);
    const expected = ["https://crawler-test.com/logo.png"];

    expect(actual).toEqual(expected);
  });

  test("relative image URL converted to absolute", () => {
    const baseURL = "https://crawler-test.com";
    const html = `
      <html><body>
        <img src="/logo.png" />
      </body></html>
    `;

    const actual = getImagesFromHTML(html, baseURL);
    const expected = ["https://crawler-test.com/logo.png"];

    expect(actual).toEqual(expected);
  });

  test("multiple images", () => {
    const baseURL = "https://crawler-test.com";
    const html = `
      <html><body>
        <img src="/one.png" />
        <img src="/two.png" />
      </body></html>
    `;

    const actual = getImagesFromHTML(html, baseURL);
    const expected = [
      "https://crawler-test.com/one.png",
      "https://crawler-test.com/two.png",
    ];

    expect(actual).toEqual(expected);
  });

  test("ignores img without src", () => {
    const baseURL = "https://crawler-test.com";
    const html = `
      <html><body>
        <img alt="no src" />
      </body></html>
    `;

    const actual = getImagesFromHTML(html, baseURL);
    const expected: string[] = [];

    expect(actual).toEqual(expected);
  });
});


describe("extractPageData", () => {
  test("extractPageData basic", () => {
    const inputURL = "https://crawler-test.com";
    const inputBody = `
      <html><body>
        <h1>Test Title</h1>
        <p>This is the first paragraph.</p>
        <a href="/link1">Link 1</a>
        <img src="/image1.jpg" alt="Image 1">
      </body></html>
    `;

    const actual = extractPageData(inputBody, inputURL);

    const expected = {
      url: "https://crawler-test.com",
      heading: "Test Title",
      first_paragraph: "This is the first paragraph.",
      outgoing_links: ["https://crawler-test.com/link1"],
      image_urls: ["https://crawler-test.com/image1.jpg"],
    };

    expect(actual).toEqual(expected);
  });

  test("handles missing heading", () => {
    const inputURL = "https://crawler-test.com";
    const inputBody = `
      <html><body>
        <p>Only paragraph.</p>
      </body></html>
    `;

    const actual = extractPageData(inputBody, inputURL);

    expect(actual.heading).toEqual("");
  });

  test("handles multiple links and images", () => {
    const inputURL = "https://crawler-test.com";
    const inputBody = `
      <html><body>
        <h1>Title</h1>
        <p>Paragraph.</p>
        <a href="/one">One</a>
        <a href="/two">Two</a>
        <img src="/img1.jpg">
        <img src="/img2.jpg">
      </body></html>
    `;

    const actual = extractPageData(inputBody, inputURL);

    expect(actual.outgoing_links).toEqual([
      "https://crawler-test.com/one",
      "https://crawler-test.com/two",
    ]);

    expect(actual.image_urls).toEqual([
      "https://crawler-test.com/img1.jpg",
      "https://crawler-test.com/img2.jpg",
    ]);
  });
});