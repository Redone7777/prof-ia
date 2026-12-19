// Une photo illisible doit afficher un message, pas échouer en silence.
import { chromium } from "playwright-core";
const browser = await chromium.launch({ channel: "msedge" });
const page = await browser.newPage();
await page.goto("http://localhost:5173/");
await page.locator("input[type=file]").setInputFiles({ name: "enonce.heic", mimeType: "image/heic", buffer: Buffer.from("pas une image") });
try {
  await page.getByRole("alert").waitFor({ timeout: 8000 });
  console.log("OK →", await page.getByRole("alert").innerText());
} catch {
  console.log("ÉCHEC : aucun message affiché");
  process.exitCode = 1;
}
await browser.close();
