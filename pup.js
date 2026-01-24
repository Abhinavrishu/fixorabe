const puppeteer = require("puppeteer");
const fs = require("fs");

const url = "https://owasp.org/Top10/2025/A01_2025-Broken_Access_Control";

(async () => {
  const browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();

  await page.goto(url, { waitUntil: "networkidle2" });

  const data = await page.evaluate(() => {

    const title = document.querySelector("h1")?.innerText;

    const sections = {};
    const h2s = [...document.querySelectorAll("h2")];

    h2s.forEach(h2 => {
      const name = h2.innerText.trim();
      let content = "";

      let el = h2.nextElementSibling;

      while (el && el.tagName !== "H2") {

        // paragraph
        if (el.tagName === "P") {
          content += el.innerText + "\n";
        }

        // list
        if (el.tagName === "UL") {
          el.querySelectorAll("li").forEach(li => {
            content += "- " + li.innerText + "\n";
          });
        }

        // table
        if (el.querySelector("table")) {
          el.querySelectorAll("tr").forEach(row => {
            const cols = [...row.querySelectorAll("td,th")]
              .map(td => td.innerText.trim())
              .join(" | ");
            content += cols + "\n";
          });
        }

        el = el.nextElementSibling;
      }

      sections[name] = content.trim();
    });

    return { title, sections };
  });

  fs.writeFileSync("A01.json", JSON.stringify(data, null, 2));
  console.log("✅ A01 scraped properly");

  await browser.close();
})();
