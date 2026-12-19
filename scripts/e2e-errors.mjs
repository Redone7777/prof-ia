// Vérifie les cas d'erreur : micro refusé, serveur de jetons en panne.
import { chromium } from "playwright-core";
const browser = await chromium.launch({ channel: "msedge", args: ["--autoplay-policy=no-user-gesture-required", "--deny-permission-prompts"] });

let page = await (await browser.newContext({ permissions: [] })).newPage();
await page.goto("http://localhost:5173/");
await page.getByRole("button", { name: "Activer le micro" }).click();
await page.getByRole("alert").waitFor({ timeout: 20000 });
console.log("Micro refusé →", await page.getByRole("alert").innerText(), "| statut:", await page.getByTestId("status").getAttribute("data-status"));

page = await (await browser.newContext()).newPage();
await page.route("**/api/token", (r) => r.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "GEMINI_API_KEY manquante" }) }));
await page.goto("http://localhost:5173/");
await page.getByLabel("Écrire une question").fill("Bonjour");
await page.getByRole("button", { name: "Envoyer", exact: true }).click();
await page.getByRole("alert").waitFor({ timeout: 20000 });
console.log("Jeton en panne →", (await page.getByRole("alert").innerText()).replace(/\n/g, " | "), "| statut:", await page.getByTestId("status").getAttribute("data-status"));
await browser.close();
