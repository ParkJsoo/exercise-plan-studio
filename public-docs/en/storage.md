# Export older records

[Project](../../README.en.md) · [All guides](index.md) · [한국어](../ko/storage.md)

The tab stores the draft and file preview in unencrypted `sessionStorage`. Browser session recovery may restore both. **처음으로** clears this consultation only. When space runs low the app prioritizes typed entries over the preview. Reload cannot restore entries if the browser blocks storage.

A separate page lets you export personal records saved by the previous version. The report page does not read them.

1. Before clearing site data, use the **same device, browser profile, protocol, host and port** used to save your records. For instance, `localhost` and `127.0.0.1` are separate origins. Start the [app](getting-started.md) on the original address. If your old port was 8171, replace 8002 in the integrated server command with 8171.
2. Visit `/export.html` on that address, for example [5174](http://127.0.0.1:5174/export.html) or [8002](http://127.0.0.1:8002/export.html). Use the original password and select **기록을 JSON으로 내보내기**.
3. Check the downloaded `personal-records.json` on a private device. **The file contains unencrypted health information.** Keep it private. The page reads local records without changing or deleting them. It cannot reset passwords, recover deleted data or import the file as a new session.
