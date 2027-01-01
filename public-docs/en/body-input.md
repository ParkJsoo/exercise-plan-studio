# Enter and discuss body composition results

[Project](../../README.en.md) · [My exercise plan](index.md#my-exercise-plan) · [All guides](index.md) · [한국어](../ko/body-input.md)

<details>
<summary>On this page</summary>

- [Read your results and ask questions](#read-your-results-and-ask-questions)
- [Input and confirmation](#input-and-confirmation)
- [Recovering from a failed read or an edit](#recovering-from-a-failed-read-or-an-edit)
- [Supported scope](#supported-scope)
- [Runtime and data handling](#runtime-and-data-handling)
- [Prepare an exercise plan with a professional](#prepare-an-exercise-plan-with-a-professional)
- [Ask about the draft schedule and exercises](#ask-about-the-draft-schedule-and-exercises)

</details>

Body composition input is optional. Confirm the person’s consent and your right to use the material before entering it. Plans can be composed without it. Confirmed measurements are used as references for explanations, goal discussions and later measurement comparisons. They do not determine strength, pain causes, rehabilitation stages, or exercise clearance.

## Read your results and ask questions

**Just curious about a term?** Choose **체성분 상담 시작** (Body composition chat) on the home page and ask “체지방량과 체지방률의 차이는?” (How do body fat mass and percentage differ?). No report is required. Choose **여기까지 들을게요** to finish or **운동 상담 이어가기** to [make a weekly plan](first-consultation.md).

<p align="center">
  <a href="../assets/screenshots/body.png"><img src="../assets/screenshots/body.png" alt="Body fat mass and percentage explained with a choice to continue or stop" width="320" align="top"></a>
</p>

**To ask about your own readings**

1. Open **결과지 입력** (Enter report) and enter the measurement date and relevant items. Use only your own data and compare readings from an image or PDF with the original as described below.
2. Confirm the comparison and select **확인하고 설명 보기**. Try synthetic values of 72 kg body weight, 18 kg body fat mass and 25% body fat. Ask “18이랑 25가 왜 달라요?” (Why are 18 and 25 different?) followed by “어떻게 계산해요?” (How is it calculated?). Use **결과지 입력 수정** for corrections. Numbers typed into chat do not overwrite measurements.
3. To keep the chat, open **요약·저장** (Summary and save), enter your password and select **이 브라우저에 저장** (Save in this browser). [Check for confirmation](storage.md#personal-history) before closing.

The browser combines prepared explanations based on [InBody’s description of the metrics](https://inbodyusa.com/blogs/inbodyblog/genetics-and-body-composition/) with values you confirm. Topics include fat mass, body fat percentage, skeletal muscle mass, weight and measurement comparisons. It does not assess individual reference ranges, diagnose conditions, clear exercise or issue prescriptions.

Reopen personal conversations in [consultation history](storage.md). Pick two dates under **내 체성분** to compare values with matching units. Check discrepancies against the original report. [What the local model receives](first-consultation.md#with-local-ai-enabled)

## Input and confirmation

1. Enter values without a file or use **결과지 선택** (select report) to open a PNG, JPEG or single-page PDF up to 10 MB.
2. If you attached a file and the local server is running on the same Mac, choose **결과지에서 값 읽기** (read values from report), or enter values manually while viewing the original. Phones and tablets currently use manual comparison.
3. Compare metric names, decimal points, units, measurement date, and locations with the original. With a file attached, check or fill **원본 위치** (source location) for each measurement you keep. Correct errors and clear unused values.
4. In consultation tools, enter the reviewer, acknowledge the comparison, and choose **확인값 사용 · 원본 제거** (use confirmed values and remove the original).

## Recovering from a failed read or an edit

- When the reader finds only some measurements, it lists the metrics it could not read. Some may be absent from the report. Enter only the values you need and can verify against the original, and check the date and units.
- If automatic reading fails, **keep the report open** and enter values manually. Retrying on the same attachment retains the numbers and date you typed. If the reader finds multiple dates or a date mismatch, compare values and units from a single date with the original and enter them manually.
- Choosing **결과지 제외** (remove report) or successfully attaching another file clears manually entered measurements, date, device and measurement conditions. **체성분 없이 계속** (continue without body composition data) clears entries and confirmed measurements for the current draft.
- Editing confirmed values invalidates their confirmation. Confirm the measurements again and repeat the review. Earlier finalized copies keep their original values.

## Supported scope

| Input | Current behavior | Limitations |
|---|---|---|
| PNG/JPEG | Preview and local OCR candidates | Accuracy for blur, camera angles, and all device models is not validated |
| Single-page PDF | Local rendering/OCR and original comparison | Automatic reading rejects multi-page PDFs. Measurements from different dates are not merged automatically |
| HEIC/HEIF | Unsupported-format guidance. Existing input retained | Convert on your device to PNG/JPEG/PDF before selecting |
| Manual entry | Date, value, unit, and reviewer recording | The user must verify the source |

Automatic reading offers unconfirmed candidates for height, weight, skeletal muscle mass, body fat mass and body fat percentage. For general documents, the metric, number and unit must appear on the same line.

For the **Korean InBody270S report**, use a full portrait page with the device label, test date and time, and graphs visible. Check the following locations.

| Metric | Where to check |
|---|---|
| Height (cm) | Height field in the header |
| Weight, skeletal muscle mass and body fat mass (kg) | End of each bar under Muscle-Fat Analysis |
| Percent body fat (%) | End of the bar below BMI under Obesity Analysis |

When the device label is recognized, the reader checks the header and graph area on the same page again. Additional candidates require a matching test date and time and consistency with the first reading. Check the original manually if the readings disagree.

Distinguish measurements from axis labels, reference ranges, target weight and past readings. If labels, units and values do not align or multiple dates appear, verify the original and enter the values manually. Layout and image quality can cause omissions or misreads even for the same device. Check other table layouts and segmental metrics manually. The reader does not convert units or reconstruct decimal points.

## Runtime and data handling

> Use automatic reading in the [integrated app](getting-started.md#optional-api-setup) on the same Mac. If the development server points `AUDITOR_API_URL` to another computer, automatic reading may forward the original file there. Enter the values manually in that case. The description below assumes the default setup on the same Mac.

Automatic reading uses Swift, Vision, and PDFKit in the local server on the same Mac. It does not run OCR inside mobile browsers or automatically connect to another PC. Use manual comparison on Windows/Linux, phones, and tablets. Use manual confirmation when Swift tools are unavailable. PDF/image originals are processed in browser memory and through the local reader's standard input. They are not sent to external AI services or device manufacturers’ APIs, and are not saved as server files or in ordinary logs.

Small screens provide original/value switching, image zoom from 100% to 400%, and scrolling within the image. PDF display depends on the browser; a separate original-viewer link is available. Close any separately opened original tab after comparison. HEIC and actual mobile camera/OS PDF delivery are not validated.

Unconfirmed entries and originals remain in memory when switching panels and are excluded from workspace saves. Original previews are released after confirmation, removal, or closing the app. Comparing the original again requires reattaching it. Confirmed records contain metric names, values, units, dates, reviewers, and minimal source locations. Manual comparison can retain a location description when the page number is unknown. Original images are excluded. Do not enter real member information on shared devices.

The local API accepts `POST /api/v1/body-input/read`, with a raw binary body and `Content-Type: image/png`, `image/jpeg`, or `application/pdf`. Responses contain candidates pending confirmation. Only local-host requests are accepted.

## Prepare an exercise plan with a professional

Follow the [first consultation guide](first-consultation.md) to choose what to share.

## Ask about the draft schedule and exercises

Choose a session and continue with [plan chat and alternatives](plan-chat.md).

---

[Your first consultation and plan →](first-consultation.md)
