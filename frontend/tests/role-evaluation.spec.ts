import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

const url = new URL("../../evals/workflow/roles.html", import.meta.url).href;
const control = (page: Page, name: string) => page.locator('[name="' + name + '"]');

async function start(page: Page, role: string, number = 1) {
  await page.goto(url + "?role=" + role);
  await control(page, "packet").fill("R7B9JA");
  await control(page, "number").fill(String(number));
}

async function download(page: Page, name = "응답 파일 받기") {
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", {name, exact:true}).click(),
  ]);
  return JSON.parse(await readFile(await file.path(), "utf8"));
}

test("네 순번에서 도구와 사례를 독립적으로 교차하고 관찰하지 못한 값은 0과 구분한다", async ({page}) => {
  await start(page, "observer");
  const set = (name:string, value:string) => control(page,name).fill(value);
  const choose = (name:string, value:string) => control(page,name).selectOption(value);
  await choose("task", "visit");
  for (let i = 1; i <= 4; i++) {
    await set("number", String(i));
    for (const step of [1, 2]) {
      await choose("step", String(step));
      const method = (i % 2 === step % 2) ? "기존 작성 방식" : "앱";
      const variant = (i <= 2) === (step === 1) ? "A" : "B";
      await expect(page.locator(".assignment")).toHaveText(method + " · 사례 " + variant);
    }
  }
  await page.click("#begin");
  for (const name of ["mode","number","packet","task","step"]) await expect(control(page,name)).toBeDisabled();
  await expect(control(page,"assistance").locator("option")).toHaveText(["선택하세요","예","아니요","미관찰"]);
  await expect(control(page,"reuse").locator('option[value="skipped"]')).toHaveCount(1);
  await choose("assistance","no");
  await choose("outcome", "complete");
  await choose("reuse","unknown");
  for (const [name,value] of Object.entries({draft:"34",review:"30",total:"50",omissions:"1",help:"0"})) await set(name, value);
  await page.click("#download");
  await expect(page.locator("#notice")).toContainText("순서");
  await set("review","37");
  await page.click("#download");
  await expect(page.locator("#notice")).toContainText("누락");
  await set("omissions","0");
  await set("wait","51");
  await page.click("#download");
  await expect(page.locator("#notice")).toContainText("대기");
  await set("wait","3");
  await choose("reuse","unknown");
  const result = await download(page);
  expect(result).toEqual({version:"roles-v2",mode:"practice",role:"observer",packet:"R7B9JA",number:4,
    task:"visit",step:"2",method:"manual",variant:"A",outcome:"complete",draft:34,review:37,total:50,
    omissions:0,edits:null,help:0,wait:3,firstHelp:null,assistance:"no",reuse:"unknown"});
});

test("보류와 시간 초과에서 완료나 초안 시점을 만들지 않는다", async ({page}) => {
  await start(page,"observer");
  await control(page,"task").selectOption("plan");
  await control(page,"step").selectOption("1");
  await page.click("#begin");
  for (const [name,value] of Object.entries({assistance:"unknown",outcome:"held",reason:"unknown",reuse:"unknown"}))
    await control(page,name).selectOption(value);
  await control(page,"total").fill("1200");
  await page.click("#download");
  await expect(page.locator("#notice")).toContainText("시간 초과");
  await control(page,"outcome").selectOption("timeout");
  const data = await download(page);
  expect(data).toMatchObject({outcome:"timeout",draft:null,review:null,help:null,total:1200,reason:"unknown"});
});

test("자유 회상을 먼저 고정하고 응답 구분과 내용은 다시 받기에도 유지한다", async ({page}) => {
  await start(page,"reader");
  await page.click("#begin");
  await expect(control(page,"action")).toHaveCount(0);
  await control(page,"recall").fill(" ");
  await page.locator("#questions button").click();
  await expect(control(page,"action")).toHaveCount(0);
  await control(page,"recall").fill("센터에 문의");
  await page.locator("#questions button").click();
  await expect(control(page,"recall")).not.toBeEditable();
  await expect(control(page,"mode")).toBeDisabled();
  await control(page,"action").fill("센터 담당자에게 문의");
  await control(page,"limits").fill("시간은 정해지지 않음");
  await control(page,"correction").selectOption("yes");
  await control(page,"assisted").selectOption("no");
  const data = await download(page);
  expect(data).toMatchObject({role:"reader",packet:"R7B9JA",number:1,recall:"센터에 문의",correction:"yes"});
  expect(data.method).toBeUndefined();
  await expect(page.locator("#download")).toBeDisabled();
  expect(await download(page,"같은 파일 다시 받기")).toEqual(data);
  await page.click("#saved");
  await expect(control(page,"packet")).toHaveValue("");
  await expect(control(page,"action")).toHaveCount(0);
});

for (const role of ["observer","expert","reader"]) {
  for (const mode of ["practice","observed"]) {
    test(role + " " + mode + " 중단 즉시 입력을 지우고 파일을 만들지 않는다", async ({page}) => {
      const files:string[] = [];
      page.on("download", file => files.push(file.suggestedFilename()));
      await start(page,role);
      if (mode === "observed") {
        await control(page,"mode").selectOption(mode);
        await page.locator("#consent input").check();
      }
      if (role === "observer") {
        await control(page,"task").selectOption("plan");
        await control(page,"step").selectOption("1");
      }
      await page.click("#begin");
      if (role === "observer") {
        await expect(control(page,"outcome").locator('option[value="stopped"]')).toHaveCount(0);
        await control(page,"total").fill("75");
      } else {
        await control(page,role === "reader" ? "recall" : "reason").fill("남기지 않을 답변");
        if (role === "reader" && mode === "observed") await page.locator("#questions button").click();
      }
      await page.getByRole("button",{name:"파일 없이 중단하기"}).click();
      await expect(page.locator("#stopped")).toBeVisible();
      await expect(page.locator("#sheet :is(input,select,textarea,button)")).toHaveCount(0);
      await page.keyboard.press("Enter");
      await page.reload();
      await expect(control(page,"packet")).toHaveValue("");
      expect(files).toEqual([]);
    });
  }
}

test("첫 응답 생략을 고정하고 재열람에서 모름과 생략을 구별하며 초안은 내보내지 않는다",async ({page})=>{
  await start(page,"reader");
  await page.click("#begin");
  await expect(page.getByText(/시간에 관한 표기/)).toHaveCount(0);
  await control(page,"recall").fill("초기 답변");
  await control(page,"recallStatus").selectOption("skipped");
  await page.locator("#questions button").click();
  await expect(control(page,"recallStatus")).toBeDisabled();
  await expect(page.getByText(/시간에 관한 표기/)).toBeVisible();
  await control(page,"action").fill("지울 내용");
  await control(page,"actionStatus").selectOption("skipped");
  await control(page,"actionStatus").selectOption("answered");
  await expect(control(page,"action")).toHaveValue("지울 내용");
  await control(page,"actionStatus").selectOption("unknown");
  await control(page,"limitsStatus").selectOption("skipped");
  await control(page,"correction").selectOption("skipped");
  await control(page,"assisted").selectOption("no");
  const data=await download(page);
  expect(data).toEqual({version:"roles-v2",role:"reader",mode:"practice",packet:"R7B9JA",number:1,
    outcome:"complete",recallStatus:"skipped",actionStatus:"unknown",limitsStatus:"skipped",
    correction:"skipped",assisted:"no"});
  await expect(page.locator("#stop")).toBeHidden();
  await expect(control(page,"recall")).toHaveValue("");
  await expect(control(page,"action")).toHaveValue("");
  expect(await download(page,"같은 파일 다시 받기")).toEqual(data);
});

test("판정 생략을 판단 보류와 구분하고 생략한 근거는 기록하지 않는다",async ({page})=>{
  await start(page,"expert");
  await page.click("#begin");
  for (const name of ["fidelity","clarity","prescription","reasonStatus"])
    await control(page,name).selectOption("skipped");
  await control(page,"limits").selectOption("hold");
  const data=await download(page);
  expect(data).toMatchObject({limits:"hold",fidelity:"skipped",reasonStatus:"skipped"});
  expect(data.reason).toBeUndefined();
});

test("독립 판정은 근거와 동의 조건을 확인하고 방법과 작성 시간을 제외한다",async ({page})=>{
  await start(page,"expert",2);
  await control(page,"mode").selectOption("observed");
  await page.click("#begin");
  await expect(control(page,"fidelity")).toHaveCount(0);
  await page.locator("#consent input").check();
  await control(page,"mode").selectOption("practice");
  await control(page,"mode").selectOption("observed");
  await expect(page.locator("#consent input")).not.toBeChecked();
  await page.locator("#consent input").check();
  await page.click("#begin");
  await expect(control(page,"number")).toBeDisabled();
  for (const [name,value] of Object.entries({fidelity:"ok",limits:"revise",clarity:"ok",prescription:"hold"}))
    await control(page,name).selectOption(value);
  await control(page,"reason").fill("상한 표시 확인");
  const result = await download(page);
  expect(result).toEqual({version:"roles-v2",role:"expert",packet:"R7B9JA",number:2,mode:"observed",
    fidelity:"ok",limits:"revise",clarity:"ok",prescription:"hold",reasonStatus:"answered",reason:"상한 표시 확인",outcome:"complete"});
});

test("초안 시각을 놓쳐도 이후 검토와 도움을 남기고 불가능한 도움 시각은 거절한다",async ({page})=>{
  await start(page,"observer");
  await control(page,"task").selectOption("visit");
  await control(page,"step").selectOption("1");
  await page.click("#begin");
  for (const [name,value] of Object.entries({assistance:"yes",outcome:"complete",reuse:"unknown"}))
    await control(page,name).selectOption(value);
  for (const [name,value] of Object.entries({review:"180",total:"240",edits:"2",help:"0",firstHelp:"70",omissions:"0"}))
    await control(page,name).fill(value);
  await page.click("#download");
  await expect(page.locator("#notice")).toContainText("도움");
  await control(page,"help").fill("1");
  expect(await download(page)).toMatchObject({draft:null,review:180,total:240,edits:2,help:1,firstHelp:70,assistance:"yes"});
});

test.describe("휴대폰 터치",()=>{
  test.use({viewport:{width:390,height:900},hasTouch:true});
  test("숫자를 편집한 채 스크롤해도 첫 탭에 응답을 받는다",async ({page})=>{
    await start(page,"observer");
    await control(page,"task").selectOption("plan");
    await control(page,"step").selectOption("1");
    await page.locator("#begin").tap();
    for(const [key,value] of Object.entries({outcome:"complete",reuse:"unknown",assistance:"no"}))
      await control(page,key).selectOption(value);
    await control(page,"total").fill("200");
    await control(page,"omissions").fill("0");
    const button=page.locator("#download");
    await button.scrollIntoViewIfNeeded();
    const [file]=await Promise.all([page.waitForEvent("download"),button.tap()]);
    expect(JSON.parse(await readFile(await file.path(),"utf8"))).toMatchObject({total:200,omissions:0});
  });
});
