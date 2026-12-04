# YouTube Voice Control

A lightweight Chrome extension (Manifest V3) that lets you control YouTube using your voice via the browser's built-in Web Speech API (`webkitSpeechRecognition`). No paid services, external libraries, or backend required.

## Installation (Load Unpacked)

1. Open Google Chrome and go to `chrome://extensions`.
2. Turn on **Developer mode** using the toggle in the top-right corner.
3. Click **Load unpacked**.
4. Select this `youtube-voice-control` folder.
5. Open [YouTube](https://www.youtube.com/) and allow microphone access when Chrome prompts you.

> **Tip:** If you see `"Mic access denied"` on the bottom-left badge, click the lock/site-settings icon in Chrome's address bar on `youtube.com`, set **Microphone** to **Allow**, and click the badge to retry.

## Voice Commands

### Stage 1
| Command | Action |
| --- | --- |
| `"play"` | Play the current video |
| `"pause"` | Pause the current video |

### Stage 2
| Command | Action |
| --- | --- |
| `"scroll down"` | Scroll down the page |
| `"scroll up"` | Scroll up the page |
| `"next"` | Go to the next video |
| `"previous"` | Go to the previous video (or browser Back) |
| `"full screen"` | Toggle full screen mode |
| `"forward"` | Jump forward 10 seconds |
| `"back"` | Jump back 10 seconds |
| `"volume up"` | Increase volume by 10% |
| `"volume down"` | Decrease volume by 10% |
| `"mute"` | Mute or unmute the video |
| `"home"` | Go to the YouTube Home page |
| `"skip"` | Click the Skip Ad button when available |

### Stage 3
| Command | Action |
| --- | --- |
| `"show numbers"` | Show numbered badges on visible video thumbnails |
| `"click 5"` | Open the video with badge number `5` (works for any shown number) |
| `"hide numbers"` | Remove the numbered thumbnail badges |

## Status Badge

A small badge appears in the bottom-left corner of YouTube showing:
- Current microphone status (`Listening...` or a clear error message if mic access is denied)
- The last spoken phrase heard by the browser
