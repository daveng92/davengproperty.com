# Marketing video plan

## Capability check (AIcutPro, 7 Dec 2026)

AIcutPro is connected in Claude as a tool set. Verified tools include: AI video/image/audio generation, voiceover stories, explainer videos, captions/auto-cut editing, upscale, cost estimate (`estimate_cost`), balance (`get_balance`), media upload, and social posting (`prepare_post`/`publish_post`). **No credits have been spent.** Every paid step will be quoted with `estimate_cost` and needs Dave's go-ahead. Nothing will be posted to social media automatically.

## Done: intro flyover (8 Dec 2026)

`projects/wynwood-grand/marketing/flyover.mp4`: 16 s, 1280×720, about 2 MB, embedded under the hero. Rendered frame by frame from our own 3D site model (`tools/capture_flyover.mjs`), titles with FFmpeg. **AIcutPro was not used and no credits were spent.** Optional next step: AIcutPro voiceover or music, quoted with `estimate_cost` before anything is generated.

## Principles

- The floor plan footage comes from **our own 3D viewer** recorded in a browser, never from an AI video model reconstructing the unit.
- AI generation only for neutral scenes (e.g. a family looking at plans) and voiceover; labelled where required.
- Every video ends with: Dave Ng, CEA R069350A, Huttons Asia Pte Ltd L3008899K, phone, davengproperty.com/wynwood-grand, "not the developer's website" and the 3D disclaimer.

## Pipeline

1. Unit walkthroughs (all 8 models are validated): a capture script like `tools/capture_flyover.mjs` that drives the floor plan viewer (`orbitTo`) instead of the site model: opens the page at 1080×1920, scripts the camera (plan → 3D → orbit → top-down → living → bedrooms → full view), saves frames.
2. FFmpeg assembles frames to H.264 9:16, burns captions from the subtitle file.
3. AIcutPro: voiceover (TTS) and optional intro scene, priced first.
4. Deliverables saved to `projects/wynwood-grand/marketing/<video>/`: final MP4, script, voiceover script, `.srt`, thumbnail concept, captions for TikTok/Instagram/Facebook, YouTube Shorts title/description, hashtags, CTA link, asset sources, cost.

## Main video (30–45 s, 9:16) script draft

| Time | Visual | Voice / caption |
|---|---|---|
| 0–4 s | Official plan, slow push in | "Considering Wynwood Grand? Don't just look at a floor plan." |
| 4–8 s | Plan with room names | "It's hard to picture how big the rooms really feel." |
| 8–20 s | Plan lifts into the 3D model, orbit, living, kitchen, bedrooms | "So I turned the official plan into a 3D model you can turn and explore." |
| 20–32 s | Phone screen recording: choose unit types, switch plan/3D | "Pick a unit type, compare layouts, tap any room." |
| 32–45 s | Agent card + disclosures | "Explore it at davengproperty.com/wynwood-grand, or WhatsApp me to arrange your preview." |

Lines about 3D are used **only after** at least one model is validated and live.

## Additional scripts (P2)

3-bed walkthrough · 4-bed walkthrough · 3 vs 4-bed comparison (facts only, no "better" claims) · how to read an EC floor plan · which layout suits which household · project intro · how to use the explorer · showflat invitation · e-application deadline reminder (only once officially confirmed).

## Cost estimate

FFmpeg/browser capture: $0. AIcutPro voiceover + one short AI scene: to be quoted with `estimate_cost` before any spend (credits, not cash, if within the existing plan).
