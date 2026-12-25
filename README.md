# Interview Baba

Interview Baba builds a personal study guide, runs a live video-call mock interview with Maya, and lets you review your work.

## Start locally

Use Node.js 24.14 or newer and npm. From the project directory, run the following commands.

```sh
npm ci
npm run build
npm start
```

Open [Interview Baba](http://127.0.0.1:4317). The app binds to loopback. If the temporary user service is already running, use the open app or stop it with `systemctl --user stop interview-bubba.service` before running another server on that port.

For development, use `npm run dev` and refresh after client edits. Restart for server changes. Set PORT in the environment to run on a different port.

### Gemini API key

Click **Add Gemini key** in the app header (or enter your free key from [Google AI Studio](https://aistudio.google.com/apikey) during setup). Your key stays in the current browser tab only and is sent only to your local server for Gemini requests. You can also set `GEMINI_API_KEY` in a private `.env` file (`chmod 600 .env`) as a server default.

By default, Interview Baba uses **`gemini-4-live`** for live two-way voice (with automatic fallback to `gemini-3.8-live` → `gemini-3.1-flash-live-preview` → `gemini-2.5-flash-native-audio-latest` if a key doesn’t have 4-live access) and **`gemini-3.8-flash`** for planning, web research, screen review, and coaching. Override either via `GEMINI_LIVE_MODEL` or `GEMINI_MODEL`.

Free-tier rate limits (`429`) trigger an automatic retry and a brief cooldown timer in the call bar instead of failing abruptly. Choose **Try a sample** to practice without any API key.

## Prepare and practice

1. Enter a role and experience level. Optionally add a resume as PDF, DOCX, TXT or pasted text. Files are read in the browser. Review the extracted text for omissions and remove contact details. Scanned PDFs require pasted text. File limits are 5 MB, the first ten PDF pages and 14,000 characters.
2. Add up to three public HTTPS links, or paste questions. With no links or questions, the app asks Gemini to research the role using Google Search. For links it uses Gemini URL Context. Read the source status in the guide and paste material that a site blocked. Avoid private or signed URLs.
3. Build the plan, work through the three lessons and mark drills practiced. The guide includes a suggested project story and sources. Check assumptions and generated answers. Choose a practical round, then start the mock interview.
4. Work through the questions. Ask Maya for help or type “I’m stuck”. A smaller exercise lets you return to the original problem. Hints, optional practice and follow-ups are separate from core results. MCQs retain the first answer. Coding records each submission and whether help preceded it. A solved problem stays solved. Explanations given is a participation count.
5. Use the speaker button for prerecorded prompts. Type or dictate into editable fields. The final discussion includes a changed requirement. Read your review, print it or download the JSON before returning to the plan. Starting a different plan clears this tab’s previous plan.

### Practical rounds

- **Built-in JS / TS editor** includes two fixed algorithm problems. Run checks three examples. Submit adds four cases. Each case runs inside a new QuickJS context in a time-limited worker. TypeScript uses Node's type stripping and supports erasable syntax. There is no type checking, package loading or console output.
- **My own tools or website** supports working in any IDE, terminal, notebook, spreadsheet, design app or website you prefer. Each exercise comes from your personalized prep plan along with suggested tools or an optional public link when relevant. Third-party sites may require their own accounts. The app doesn't control your workspace or receive its test results.
- **Skip practical round** starts with role knowledge questions and proceeds to discussion.

### Screen coaching

Open the task first. Choose **Share screen** and select only the desired tab or window. Hide passwords, notifications and private data. You can skip sharing entirely and submit your own explanation.

- The initial preview stays local. Screen capture uses video only. The app does not record video or save screenshot files.
- **Send snapshot to Gemini** sends the visible frame and task description for feedback. **Auto-check every 30s** requests separate confirmation, then sends one frame immediately and up to nine more at roughly 30-second intervals. Check timing may vary when a browser throttles a background tab. Pausing prevents further scheduled sends. A frame already transmitted cannot be recalled.
- **Keep Maya on top** opens a floating companion on browsers with Document Picture-in-Picture support. Closing that window pauses automatic checks. **Stop sharing** ends capture. Leaving the exercise or ending the interview also stops capture.
- The review keeps textual screen feedback separate from tested code. Screenshots can miss changes or be misread. External work is self-reported.

## Data and limits

Resume text, questions and role are submitted to Gemini for personal plans. Search and link retrieval are separate calls that receive the role, level and public URLs. The browser discards the raw form when the interview begins. The generated plan can contain details from the resume. The tab's session storage holds the plan, drafts and interview transcript, including text feedback. It does not contain the original file, screenshot data or the API key. A downloaded review can contain code, personal answers and coaching. Private editor notes stay out of exports.

Gemini coaching can send relevant code, recent messages, questions, answers and summaries to Google. Switch to local practice beside Conversation to disable coaching. Optional dictation uses the browser's speech service, which may process audio remotely. The candidate camera is disabled. Maya is fictional. The face uses animated portrait frames and audio-level mouth movement. Newly generated messages are text.

This prototype has no accounts or remote proctoring. Local results are editable by the learner. Generated questions may have incorrect keys or assumptions. Avoid using this for hiring decisions. Before any shared deployment, add authentication, consent and deletion controls, independently isolated execution, usage budgets, reviewed questions and reliability tests.

## Checks

Run the server first for browser checks. The default tests use local fixtures and synthetic content. They do not need access to a personal resume or desktop.

```sh
npm test
npm run e2e
```

The browser suite expects Chrome. It opens an isolated test tab to exercise native tab sharing. The snapshot test uses a synthetic canvas and a simulated clock. Set TEST_PDF to a local, non-sensitive text PDF to check extraction too. With a working key, `LIVE_GEMINI=1 node tests/prep.mjs` exercises live URL retrieval, planning and one synthetic IDE screenshot. `LIVE_GEMINI=1 node tests/e2e.mjs` exercises live chat, follow-up and coaching. Both can use paid quota.
