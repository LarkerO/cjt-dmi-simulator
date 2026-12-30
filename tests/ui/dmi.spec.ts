import { test, expect } from "@playwright/test";
import fs from "node:fs";
fs.mkdirSync("audit/screenshots", { recursive: true });
test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("dmi-screen")).toBeVisible();
});
test("standard coordinate regions, minimum resolution and 4:3 scaling", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1000, height: 720 });
  const screen = page.getByTestId("dmi-screen");
  await expect.poll(async () => (await screen.boundingBox())!.width).toBe(640);
  const bounds = (await screen.boundingBox())!;
  expect(bounds.width).toBe(640);
  expect(bounds.height).toBe(480);
  for (const [name, x, y, w, h] of [
    ["C8", 0, 300, 54, 27],
    ["C9", 0, 327, 54, 27],
    ["C1", 159, 300, 70, 54],
    ["D", 334, 0, 244, 300],
    ["E23", 54, 454, 234, 26],
    ["E16a", 334, 400, 65, 80],
    ["F", 578, 0, 62, 480],
  ] as const) {
    const box = (await page.locator(`[data-region="${name}"]`).boundingBox())!;
    expect(box.x - bounds.x, name).toBeCloseTo(x, 0);
    expect(box.y - bounds.y, name).toBeCloseTo(y, 0);
    expect(box.width, name).toBeCloseTo(w, 0);
    expect(box.height, name).toBeCloseTo(h, 0);
  }
  await screen.screenshot({ path: "audit/screenshots/normal-640.png" });
  await page.setViewportSize({ width: 1800, height: 1150 });
  await expect
    .poll(async () => (await screen.boundingBox())!.width)
    .toBeGreaterThan(640);
  const big = (await screen.boundingBox())!;
  expect(big.width).toBeGreaterThan(640);
  expect(big.width / big.height).toBeCloseTo(4 / 3, 4);
  await screen.screenshot({ path: "audit/screenshots/normal-large.png" });
  await page.setViewportSize({ width: 640, height: 480 });
  expect((await screen.boundingBox())!.width).toBeGreaterThanOrEqual(640);
  expect(errors).toEqual([]);
});
test("TSM, trip confirmation and D7 first-target slope screenshots", async ({
  page,
}) => {
  await page.getByRole("button", { name: "TSM 目标监控", exact: true }).click();
  await page.getByRole("button", { name: "⏸ 暂停仿真", exact: true }).click();
  await expect(page.locator('[data-region="D7"]')).toBeVisible();
  await page
    .getByTestId("dmi-screen")
    .screenshot({ path: "audit/screenshots/tsm.png" });
  await page.getByLabel("教员模式").selectOption("TR");
  await expect(page.locator('[data-region="C1"]')).toContainText(
    "停车后确认冒进",
  );
  await expect(page.getByTestId("f8")).toBeDisabled();
  await page.keyboard.press("F8");
  await expect(page.locator('[data-region="B"]')).toContainText("冒进");
  await page
    .getByTestId("dmi-screen")
    .screenshot({ path: "audit/screenshots/trip.png" });
});
test("draft train preset cancels without mutating live data; F keys stay in modal", async ({
  page,
}) => {
  await page.getByRole("button", { name: "待机发车流程", exact: true }).click();
  await page.getByTestId("f1").click();
  await page.getByTestId("f3").click();
  await expect(page.getByLabel("列车长度", { exact: true })).toHaveValue("209");
  await page.getByTestId("f2").click();
  await expect(page.getByLabel("列车长度", { exact: true })).toHaveValue("415");
  await page.getByTestId("f8").click();
  await page.getByTestId("f3").click();
  await expect(page.getByLabel("列车长度", { exact: true })).toHaveValue("209");
  await page.getByLabel("列车长度", { exact: true }).fill("-1");
  await page.getByTestId("f6").click();
  await expect(page.getByTestId("modal")).toContainText("列车长度必须在");
  await page
    .getByTestId("modal")
    .screenshot({ path: "audit/screenshots/data-validation.png" });
});
test("standby data entry, feedback brake test and F6-confirmed startup", async ({
  page,
}) => {
  await page.getByRole("button", { name: "待机发车流程", exact: true }).click();
  await page.getByTestId("f6").click();
  await expect(page.getByTestId("modal")).toContainText("启动确认");
  await page.getByTestId("f6").click();
  await expect(page.getByLabel("列车长度", { exact: true })).toBeVisible();
  await page.getByTestId("f6").click();
  await expect(page.getByTestId("modal")).not.toBeVisible();
  await page.getByRole("button", { name: "主菜单", exact: true }).click();
  await page
    .getByRole("button", { name: "仿真制动测试", exact: true })
    .first()
    .click();
  await page.getByTestId("f6").click();
  await expect(page.getByTestId("modal")).toContainText("PASSED", {
    timeout: 10000,
  });
  await page.getByTestId("f8").click();
  await page.getByTestId("f6").click();
  await page.getByTestId("f6").click();
  await expect(page.locator('[data-region="B"]')).toContainText("完全");
});
test("moving emergency brake cannot release through F7 and confirmation", async ({
  page,
}) => {
  await page.getByRole("button", { name: "⏸ 暂停仿真", exact: true }).click();
  await page.getByRole("button", { name: "紧急 EB", exact: true }).click();
  await expect(page.getByTestId("f7")).toBeDisabled();
  await page.keyboard.press("F7");
  await page.keyboard.press("F6");
  await expect(
    page.locator('[data-region="C9"] [data-brake="EB"]'),
  ).toBeVisible();
  await expect(page.locator('[data-region="C1"]')).toContainText("等待停车");
  await page
    .getByTestId("dmi-screen")
    .screenshot({ path: "audit/screenshots/emergency-moving.png" });
});
test("C3 isolation blacks screen, C2 isolation retains mode and only cab signal", async ({
  page,
}) => {
  await page.getByRole("button", { name: "待机发车流程", exact: true }).click();
  await page.getByLabel("教员模式").selectOption("IS");
  await expect(page.getByTestId("isolated-blackout")).toBeVisible();
  await page
    .getByTestId("dmi-screen")
    .screenshot({ path: "audit/screenshots/c3-isolation.png" });
  await page.getByLabel("教员模式").selectOption("SB");
  await page.getByTestId("f4").click();
  await page.getByTestId("f2").click();
  await page.getByTestId("f6").click();
  await page.locator('[data-region="C1"]').click();
  await expect(page.locator('[data-region="C8"]')).toHaveText("CTCS 2");
  await page.getByLabel("教员模式").selectOption("IS");
  await expect(page.getByTestId("isolated-blackout")).not.toBeVisible();
  await expect(page.locator('[data-region="B"]')).toContainText("隔离");
  const dialLabels = await page
    .locator('[data-region="B"] svg text')
    .allTextContents();
  for (const value of [
    "0",
    "50",
    "100",
    "150",
    "200",
    "250",
    "300",
    "350",
    "400",
  ])
    expect(dialLabels.map((v) => v.trim())).toContain(value);
  await expect(page.locator('[data-region="D7"]')).not.toBeVisible();
  await page
    .getByTestId("dmi-screen")
    .screenshot({ path: "audit/screenshots/c2-isolation.png" });
});
test("C3 and C2 menu paths and volume/brightness submenus", async ({
  page,
}) => {
  await page.getByTestId("f5").click();
  await expect(page.getByTestId("f1")).toHaveText("制动测试");
  await page.getByTestId("f2").click();
  await expect(page.getByTestId("modal")).toContainText("音量");
  await page.getByTestId("f2").click();
  await expect(page.getByTestId("modal")).toContainText("55%");
  await page.getByTestId("f8").click();
  await page.getByTestId("f3").click();
  await expect(page.getByTestId("modal")).toContainText("亮度");
  await page.getByTestId("f8").click();
  await page.getByTestId("f8").click();
});
