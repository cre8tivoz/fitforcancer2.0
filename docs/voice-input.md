# Voice input (known issue)

**Status: switched off.** Tracked in [issue #123](https://github.com/cre8tivoz/fitforcancer2.0/issues/123). Help wanted.

ATHENA had a microphone button that turned speech into text in the chat box. It is hidden because it does not work reliably on iPhone and iPad, and most people use Fit For Cancer on a phone. People can still use their keyboard's own dictation (the 🎤 on the iOS keyboard), which works in any text box.

## What goes wrong

On Safari for iPhone and iPad:

1. Tap the mic and allow microphone access.
2. iOS beeps, the amber microphone dot appears, and the first words are transcribed.
3. Stop, then tap the mic again. iOS beeps and the dot appears, but **no words come back and no error is reported.**

This matches an open WebKit problem. After one session, later sessions start but deliver nothing:

- [WebKit bug 321436](https://bugs.webkit.org/show_bug.cgi?id=321436)
- [WebKit bug 317741](https://bugs.webkit.org/show_bug.cgi?id=317741)
- [Web Speech API issue #96](https://github.com/WebAudio/web-speech-api/issues/96), where a WebKit maintainer suggests the iOS audio session is being deactivated

Most reports blame other audio playing on the page. Fit For Cancer plays no audio, so that is not the trigger here.

## What has been tried

| PR | Change | Result on iPhone |
|---|---|---|
| #120 | Allowed the microphone in the `Permissions-Policy` header. Kept one recogniser for the page and stopped re-creating it on every render. Added error messages. | Works once only |
| #122 | A fresh recogniser for every tap. Watchdog timers. Shows half-heard words. Then switched the feature off. | Works once only |

Workarounds reported elsewhere are unproven and contradict each other. They include waiting 3 to 15 seconds between sessions, keeping one recogniser per page, using `continuous: false` with automatic restarts, and a watchdog that rebuilds the recogniser when it goes quiet.

## Where the code is

| Path | What it does |
|---|---|
| `hooks/useSpeech.ts` | The dictation hook (Web Speech API), plus the `VOICE_INPUT_ENABLED` switch |
| `components/AthenaAssistantPage.tsx` | Shows the mic button only when `VOICE_INPUT_ENABLED` is true |
| `vercel.json` | `Permissions-Policy` header. `microphone=()` blocks the microphone; `microphone=(self)` allows it for this site |
| `tests/use-speech.test.ts` | Hook tests with a stand-in recogniser, plus checks that the switch and the header agree |
| `components/Resources.tsx` | The privacy notice section on voice dictation |

## How to switch it on for testing

1. Set `VOICE_INPUT_ENABLED = true` in `hooks/useSpeech.ts`.
2. Change `microphone=()` to `microphone=(self)` in `vercel.json`. A test fails if the two disagree.
3. Push a branch and open the Vercel preview on a real iPhone or iPad. Headless browsers cannot run real speech recognition.
4. Dictate at least five times in a row, stopping in between, and try Send in the middle.
5. Repeat in Chrome and Edge on a computer.
6. Update the privacy section in `components/Resources.tsx` before switching it on for everyone.

## Options for a fix

1. **Make Web Speech work on iOS.** Find a workaround that holds up on real devices. It's free, but it depends on Safari's behaviour.
2. **Server-side transcription.** Record with `MediaRecorder` and send the audio to a speech-to-text service. This works everywhere, but it adds cost, and voice recordings about someone's health would go to another provider. It needs a maintainer decision and a privacy notice update first (see "Discuss with a maintainer first" in [AGENTS.md](../AGENTS.md)).
3. **Lean on keyboard dictation.** Make the iOS keyboard mic easier to find instead of offering our own button.

## Smaller known edge cases

These are in [issue #121](https://github.com/cre8tivoz/fitforcancer2.0/issues/121). Fix them when the feature comes back:

- A clear in another tab can cancel a brand-new recording.
- Cancelled recognisers are let go without confirming the browser stopped.
- Pressing Enter while sending is blocked drops half-heard words.
