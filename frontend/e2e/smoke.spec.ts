/**
 * One smoke test per role: sign in → the role's main action → sign out. Needs the demo data
 * (`python manage.py seed_demo`); every demo password is Demo@1234. The reception test registers a
 * patient and the suite deletes it again at the end (as admin, through the API).
 */
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const PASSWORD = "Demo@1234";
const PATIENT_LOGIN = process.env.E2E_PATIENT ?? `PCT-${new Date().getFullYear()}-0002`;
let registered: number | null = null;

async function signIn(page: Page, username: string, home: RegExp) {
  await page.goto("/login");
  await page.getByLabel(/username|patient id|email/i).fill(username);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: /log in|sign in/i }).click();
  await expect(page).toHaveURL(home);
}

async function signOut(page: Page) {
  await page.getByRole("button", { name: /account menu/i }).click();
  await page.getByRole("menuitem", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/login/);
}

/** An API session as the admin, for cleaning up what the tests created. */
async function adminApi(request: APIRequestContext) {
  await request.get("/api/auth/csrf/");
  const state = await request.storageState();
  const csrf = state.cookies.find((cookie) => cookie.name === "csrftoken")?.value ?? "";
  const login = await request.post("/api/auth/login/", {
    data: { username_or_email: "admin_demo", password: PASSWORD },
    headers: { "X-CSRFToken": csrf },
  });
  expect(login.ok()).toBeTruthy();
  return csrf;
}

test.afterAll(async ({ request }) => {
  if (!registered) return;
  const csrf = await adminApi(request);
  const deleted = await request.delete(`/api/patients/${registered}/`, { headers: { "X-CSRFToken": csrf } });
  expect(deleted.status()).toBe(204);
});

test("reception registers a new patient", async ({ page }) => {
  await signIn(page, "reception", /\/reception$/);
  await page.getByRole("link", { name: "Register a patient" }).click();
  await expect(page).toHaveURL(/\/reception\/new-patient$/);

  const phone = `9${String(Date.now()).slice(-9)}`;
  await page.locator('input[name="first_name"]').fill("Smoke");
  await page.locator('input[name="last_name"]').fill("Test");
  await page.locator('input[name="date_of_birth"]').fill("1990-05-17");
  await page.getByRole("combobox", { name: "Gender" }).click();
  await page.getByRole("option", { name: "Female" }).click();
  await page.locator('input[name="phone"]').fill(phone);

  const created = page.waitForResponse(
    (r) => r.url().endsWith("/api/patients/") && r.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Register patient" }).click();
  const response = await created;
  expect(response.status()).toBe(201);
  registered = ((await response.json()) as { id: number }).id;

  await expect(page.getByRole("heading", { name: "Smoke Test is registered" })).toBeVisible();
  await expect(page.locator("#content").getByText("Temporary password", { exact: true })).toBeVisible();
  await signOut(page);
});

test("doctor finds a patient with the command palette and opens their visits", async ({ page }) => {
  await signIn(page, "dr_mehta", /\/doctor$/);
  await page.getByRole("button", { name: /^Search/ }).click(); // Ctrl K does the same
  await page.getByRole("combobox").fill(PATIENT_LOGIN);
  const result = page.getByRole("option", { name: new RegExp(PATIENT_LOGIN) });
  await expect(result).toBeVisible();
  await result.click();
  await expect(page).toHaveURL(/\/doctor\/patients\/\d+$/);
  await page.getByRole("tab", { name: "Visits" }).click();
  await expect(page.getByRole("link", { name: /Open the record of/ }).first()).toBeVisible();
  await signOut(page);
});

test("admin reads the analytics and the audit log", async ({ page }) => {
  await signIn(page, "admin_demo", /\/admin$/);
  await expect(page.getByRole("heading", { name: "Clinic analytics" })).toBeVisible();
  await expect(page.getByText("Patients seen", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Audit log" }).first().click();
  await expect(page).toHaveURL(/\/admin\/audit-log$/);
  // The day book: open the first single entry (folded repeats open in place instead).
  await page.locator("#content li > button:not([aria-expanded])").first().click();
  await expect(page.getByRole("dialog").getByText("IP address")).toBeVisible();
  await page.keyboard.press("Escape"); // close the entry sheet before using the account menu
  await signOut(page);
});

test("patient opens their prescriptions in the portal", async ({ page }) => {
  await signIn(page, PATIENT_LOGIN, /\/portal$/);
  await page
    .getByRole("link", { name: /prescriptions/i })
    .first()
    .click();
  await expect(page).toHaveURL(/\/portal\/prescriptions$/);
  await expect(page.getByRole("heading", { name: "Prescriptions", level: 2 })).toBeVisible();
  await signOut(page);
});
