# Satsy web QA (Playwright)

End-to-end tests for the web app and every transactional email, mapped to the
test-case catalogue in `docs/qa/Satsy_End_to_End_Test_Cases.xlsx` (web sheets
01–14 and 33) plus `catalog/extra-cases.json` (emails). Chat is tested
elsewhere.

```bash
docker compose up -d          # repo root: Postgres + Redis
npm ci                        # here, and in ../api and ../app
npm test                      # everything, ~10–15 min
npm run report                # → reports/latest.md, one line per test case
```

The suite starts its own stack on separate ports (web 3010, API 3110, fakes
3999) with its own database (`satsy_e2e`) and Redis index, so `npm run dev`
keeps running untouched. Resend, Tripay, S3, OpenAI embeddings and WAHA are
replaced by `support/fake-services.mjs`; no real email or payment leaves the
machine. Sign-in skips Google by signing the session cookie with the API's
`SESSION_SECRET`.

Everything else — running one sheet, triaging failures, writing new tests,
the helpers — is in the Claude skill at `.claude/skills/qa-web/SKILL.md`.
In Claude Code: `/qa-web`.

Suite chat WhatsApp/Telegram dengan AI asli memakai konfigurasi terpisah dan opt-in berbayar. Lihat [chat/README.md](chat/README.md) untuk skenario, pemeriksaan offline, menjalankan suite, serta laporan bubble chat.


## Mobile workspace UI

`npm run test:mobile-ui` runs the populated workspace at 360, 390, 768, and
1280 pixels in both themes, plus navigation, mobile filters, short-viewport
forms, creating a task, and accessibility checks. It builds and starts a separate production web
server on 3002 and an in-memory synthetic API on 3190. No database, real
account, messages, or payments are used. This suite complements the real
API end-to-end suite; it does not verify backend integrations.

The ports can be changed with `MOBILE_UI_WEB_PORT` and `MOBILE_UI_API_PORT`.
