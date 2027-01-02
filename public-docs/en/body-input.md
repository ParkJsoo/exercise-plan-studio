# Check your report

[Project](../../README.en.md) · [All guides](index.md) · [한국어](../ko/body-input.md)

This app is for adults aged 19–64 with their own single Korean InBody270S body composition report. Verify the format yourself. Other models, thermal slips and app screens are unsupported. If you lack the original, ask your testing center for the full report. **119 긴급 안내** opens emergency guidance for Korea without consent or a file. The question box flags some symptom phrases. It can miss or misread them. Do not rely on it to identify emergencies.

A prior symptom, family history or denial in a question may prompt medical review or clarification. A possible current emergency in the same input takes priority.

1. Confirm eligibility, agree to temporary processing and select **내 결과지 확인하기**. Read the paper or open a PNG, JPEG or one-page PDF up to 10 MB. HEIC and HEIF are unsupported. Selecting a file opens a local preview. Only **결과지에서 값 읽기** sends the file to the [reader on the same Mac](getting-started.md).
2. Verify the model and test date at the top. Check height (cm) in the header, weight, skeletal muscle and fat mass (kg) in the muscle–fat panel and percent body fat (%) in the obesity panel. Copy current bar-end values including trailing zeros. Exclude ticks, history and targets. Pounds and inches cannot be converted or confirmed.
3. Check **수치·소수점·단위 확인** for at least one item and select **확인하고 설명 보기**. Only checked values are explained. Use **결과지 입력 수정** to edit and recheck a value. Recheck conflicting items together. You can view independent, verified items separately.
4. Choose a question or a confirmed item. Optionally add interests and known constraints under **질문에 관심사 덧붙이기**. Expand **출처와 적용 한계** for references and their limits. Source links open external sites in new tabs and contain no input values.
5. Use **다른 질문 보기** to change questions or **마치고 입력 지우기** to end the session. Editing the same sheet preserves the question and interests and rebuilds the explanation from rechecked values. Replacing the sheet or ending the session clears selections, corrections and the preview. Close any PDF tabs you opened separately.

## Examples

- Confirm weight 72.0 kg, fat mass 18.0 kg and body fat 25.0%. Choose **체지방량과 체지방률은 왜 다른가요?** to see the calculation `18.0 ÷ 72.0 × 100 = 25.0%`. If the percentage is missing, the app leaves it blank. You can still view confirmed fat mass separately.
- Skeletal muscle mass estimates muscle weight. The app does not infer performance or lifting loads from it. For visceral fat level, the app explains the term only. It does not substitute another metric for a personal reading.

## Recovering from a failed read

- The reader needs a recognizable header and analysis panels. Manually verify rows marked missing, duplicate, conflicting, unreadable, wrong unit or out of range. For images, **원본 대조** highlights the candidate’s location.
- An uncertain layout, an ambiguous timestamp or a date correction stops automatic entry. Check the original for a single test and re-enter the values. Replacing a report clears earlier entries and confirmations.
- After connection, reader or response errors, retry with the same file or type the values. **읽기 중단** cancels application of the result. A running local read may briefly block a retry.

OCR cannot guarantee authenticity or accuracy.

## Ask in a sentence

With the [local model](getting-started.md) enabled, select **문장으로 질문하기** after verification. Enter up to 300 characters in Korean. Omit names, contact details and identifiers. **문장 분석** sends the text and temporary request metadata to the server on the same computer. The model receives the text and candidate spans. The app does not attach the report or checked measurements.

- Compare the quoted spans with the proposed question before accepting. The model can miss or misclassify details. For withdrawals, negation, other people or conflicts with existing choices, use **관심사와 질문 직접 선택** to select what applies to you.
- For a measurement or date correction, select **다시 대조** for the item and check the original. Numbers in the text never update the report automatically.
- After a connection failure you can edit or retry. **분석 취소** discards results. Inference already in progress may continue locally. Follow any emergency guidance or symptom prompts first. You can view explanations or finish without analysis.

## Inspect individual claims

The questions about fat mass and percentage, muscle mass and strength, and visceral fat level start with fixed explanations. Enable the [retrieval API](getting-started.md) and select **로컬 근거 검색** to inspect two reviewed statements and their sources. Expand each statement for the source location and exclusions. **검색 순위와 채택 이유** shows the query, candidates and selection. Scores measure lexical relevance.

- Recheck missing or inconsistent fields first. Use **검색 취소** to cancel, **검색 다시 시도** to retry or **기본 설명 보기** to return to the fixed explanation with your input intact. After cancellation the model may remain busy until inference finishes.
- Under **다른 질문 보기 → 검색 자료의 한계 확인하기**, try converting visceral fat level to kg and asking about swimming technique. Even a positive match is excluded if it cannot support the answer. These examples test predefined questions only.
