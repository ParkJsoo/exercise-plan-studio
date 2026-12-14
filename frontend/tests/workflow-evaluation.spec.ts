import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

const url = new URL("../../evals/workflow/index.html", import.meta.url).href;
const click = (page: Page, id: string) => page.locator("#" + id).click();

async function finish(page: Page, edits: number, outcome = "complete") {
  await click(page, "start");
  await page.clock.fastForward(5000);
  await click(page, "draft");
  await page.clock.fastForward(4000);
  await click(page, "finish");
  await page.selectOption("#outcome", outcome);
  await page.fill("#edits", String(edits));
  await page.getByRole("button", { name: "결과 기록" }).click();
}

test.beforeEach(async ({ page }) => {
  await page.clock.install();
  await page.goto(url);
  await expect(page.locator("#results")).toContainText("기록이 없습니다");
});

test("공개 뒤에만 측정하고 두 방식 모두 완료한 쌍만 비교한다", async ({ page }) => {
  await click(page, "prepare");
  await expect(page.locator("#case")).toBeHidden();
  await expect(page.locator("#title")).toContainText("수기 작성 · 사례 A");
  await finish(page, 3);
  await expect(page.locator("#title")).toContainText("앱 작성 · 사례 B");
  await finish(page, 0);
  await expect(page.locator("#results")).toContainText("수정 3건");
  await expect(page.locator("#results")).toContainText("수정 0건　1/1");
  await click(page, "prepare");
  await expect(page.locator("#title")).toContainText("앱 작성 · 사례 A");
  await finish(page, 2, "missing");
  await finish(page, 1);
  await expect(page.locator("#results")).toContainText("수기 2/2 · 앱 1/2");
  await expect(page.locator("#results")).toContainText("완료한 1쌍");
  await expect(page.locator("#mode")).toBeDisabled();
  await page.fill("#number", "1");
  await click(page, "prepare");
  await expect(page.locator("#notice")).toContainText("이미");
});

test("중단과 시간 초과를 남기고 저장한 첫 과제에서 이어 간다", async ({ page }) => {
  await page.fill("#number", "3");
  await click(page, "prepare");
  await expect(page.locator("#title")).toContainText("수기 작성 · 사례 B");
  await click(page, "start");
  await expect(page.locator("#finish")).toBeDisabled();
  await click(page, "stop");
  const download = page.waitForEvent("download");
  await click(page, "save");
  const path = await (await download).path();
  const data = JSON.parse(await readFile(path, "utf8"));
  expect(data.mode).toBe("practice");
  expect(data.records[0]).toMatchObject({number:3, step:0, draft:null, outcome:"stopped", edits:null});
  await expect(page.locator("#saved")).toBeVisible();
  const warning = page.waitForEvent("dialog");
  const closing = page.close({runBeforeUnload:true});
  const dialog = await warning;
  expect(dialog.type()).toBe("beforeunload");
  await dialog.dismiss();
  await closing;
  await click(page, "saved");
  await page.reload();
  await page.setInputFiles("#load", path);
  await expect(page.locator("#notice")).toContainText("불러왔습니다");
  await page.fill("#number", "3");
  await click(page, "prepare");
  await expect(page.locator("#title")).toContainText("앱 작성 · 사례 A");
  await click(page, "start");
  await click(page, "draft");
  await page.clock.fastForward(1200000);
  await expect(page.locator("#results")).toContainText("시간 초과");
  await expect(page.locator("#results")).toContainText("완료한 0쌍");
  await expect(page.locator("#results")).not.toContainText("중앙값");
});

test("연습과 실측 혼합, 중복 및 잘못된 기록은 파일 묶음 전체를 거절한다", async ({ page }) => {
  const row = {number:4, step:0, draft:35, total:55, outcome:"complete", edits:2};
  const file = (records: unknown[], mode = "practice") => ({
    name: "trial.json", mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({version:"workflow-v1", mode, records})),
  });
  for (const bad of [file([row], "observed"), file([row]), file([{...row,step:1}]), file([row, {...row,step:1,draft:60}].map(r => ({...r,number:3}))),
    file([{...row,number:3,edits:-1}]), file([{...row,number:3,extra:"name"}])]) {
    await page.setInputFiles("#load", [file([row]), bad]);
    await expect(page.locator("#notice")).toContainText("못했습니다");
    await expect(page.locator("#results")).toContainText("기록이 없습니다");
  }
  const other = {...row,step:1,draft:45,total:80,edits:1};
  await page.setInputFiles("#load", file([row, other, {...row,number:1}, {...other,number:1,total:60}]));
  await expect(page.locator("#results")).toContainText("초안 0초 · 전체 10초 · 수정 0건");
});

for (const width of [390, 820, 1320]) {
  test("관찰 기록지의 휴대폰·태블릿·PC 조작 " + width, async ({ page }) => {
    await page.setViewportSize({width, height:844});
    await page.fill("#number", "4");
    await click(page, "prepare");
    await expect(page.locator("#title")).toContainText("앱 작성 · 사례 B");
    await click(page, "cancel");
    await click(page, "prepare");
    await click(page, "start");
    await expect(page.locator("#start")).toBeHidden();
    await expect(page.locator("#date")).toHaveText("2026-12-07");
    await expect(page.locator("#cancel")).toBeHidden();
    await click(page, "draft");
    await click(page, "finish");
    await page.locator("#score button").click();
    await expect(page.locator("#score")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.selectOption("#outcome", "complete");
    await page.fill("#edits", "0");
    await page.locator("#score button").click();
    await finish(page, 1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}
