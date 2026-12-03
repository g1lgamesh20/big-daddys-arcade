// Real Chromium UI smoke tests. All player data is fictional and in memory.
// Local HTTP server only; never use production credentials or provider APIs.
const { test, expect } = require("@playwright/test");

test("ACE issues a challenge and BLAZE accepts it", async ({ page }) => {
 await page.goto("http://127.0.0.1:8765/duel-offline-demo.html");
 await expect(page.locator("#demo-status")).toContainText("Choose a fictional player");
 await page.getByRole("button",{name:"Verify simulated Player Pass"}).click();
 await expect(page.locator("#demo-status")).toContainText("Fictional Player Pass active");
 const composer=page.locator(".duel-invite-composer");
 await composer.locator('select[name="opponent"]').selectOption("22222222-2222-4222-8222-222222222222");
 await composer.locator('select[name="game"]').selectOption("42");
 await composer.locator('input[name="oath"]').check();
 await composer.getByRole("button",{name:/ISSUE CHALLENGE/}).click();
 await expect(composer.locator("[data-duel-status]")).toContainText("CHALLENGE ISSUED");
 await page.locator("#player").selectOption("beta");
 await page.getByRole("button",{name:"Verify simulated Player Pass"}).click();
 const prompt=page.locator(".duel-prompt-overlay");
 await expect(prompt).toBeVisible();
 await expect(prompt).toContainText("ACE HAS CHALLENGED YOU");
 await prompt.getByRole("button",{name:/ACCEPT DUEL/}).click();
 await expect(prompt).toContainText("GET READY!... FIGHT!!!");
 await expect(page.locator("#demo-status")).toContainText("accepted");
});

test("unverified guest cannot issue challenges",async({page})=>{
 await page.goto("http://127.0.0.1:8765/duel-offline-demo.html");
 await page.locator("#player").selectOption("guest");
 await page.getByRole("button",{name:"Verify simulated Player Pass"}).click();
 await expect(page.locator("#demo-status")).toContainText("rejected");
 await expect(page.locator(".duel-invite-composer button[type=submit]")).toBeDisabled();
});

test("sign-out locks the composer and clears challenge popup",async({page})=>{
 await page.goto("http://127.0.0.1:8765/duel-offline-demo.html");
 await page.getByRole("button",{name:"Verify simulated Player Pass"}).click();
 await page.getByRole("button",{name:"Inject fictional incoming challenge"}).click();
 await expect(page.locator(".duel-prompt-overlay")).toBeVisible();
 // Simulate an external Player Pass revocation while the modal has focus.\n // A real user cannot click controls behind an accessible modal.\n await page.evaluate(() => document.getElementById("logout").click());
 await expect(page.locator(".duel-prompt-overlay")).toBeHidden();
 await expect(page.locator(".duel-invite-composer button[type=submit]")).toBeDisabled();
});

test("decline and remind-later require explicit button clicks",async({page})=>{
 await page.goto("http://127.0.0.1:8765/duel-offline-demo.html");
 await page.getByRole("button",{name:"Verify simulated Player Pass"}).click();
 await page.getByRole("button",{name:"Inject fictional incoming challenge"}).click();
 const prompt=page.locator(".duel-prompt-overlay");
 await prompt.getByRole("button",{name:/REMIND ME LATER/}).click();
 await expect(prompt).toBeHidden();
 await page.getByRole("button",{name:"Refresh demo"}).click();
 await expect(prompt).toBeHidden();
 await page.getByRole("button",{name:"Inject fictional incoming challenge"}).click();
 await expect(prompt).toBeVisible();
 await prompt.getByRole("button",{name:/DECLINE DUEL/}).click();
 await expect(prompt).toContainText("BAWK!");
});
