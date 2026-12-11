# Album Cover Rebuild (works for any iconic image or moment)

An agent skill and a small Node script for one short-video format: open on a real, iconic image, push into the
subject, flash into AI "behind-the-scenes" footage of the moment that was never filmed, tell one verified secret
about it in short captions, then flash back to the real image. The song plays the whole way through.

The image does not have to be an album cover. It works the same for a famous music photo or a still from an iconic
moment (a performance, an award show, a music video). Set `hero` to the image (any aspect ratio; it is fitted
into the 9:16 frame on `background`) and `focus` to the subject's centre on it.

We first made it for the Ready to Die cover (the baby who wasn't Biggie) at [Aluxe Room](https://aluxeroom.com),
a recording studio in Queens, NY, and it is now a weekly series for us.

- **SKILL.md** - the method: structure, likeness spec, cover choice, QA checklist, posting, rights and safety.
  Drop the folder into any agent's skills directory (Claude Code, ThinkForce, etc.).
- **cover-rebuild.mjs** - `stills` (image-to-image likeness stills), `clips` / `poll` (image-to-video),
  `build` (ffmpeg + headless Chrome captions -> 1080x1920 reel, cover frame and a QA contact sheet).
- **examples/ready-to-die.json** - the full config behind the original reel.

```bash
export SUME_API_KEY=...          # or set "keyFile" in the config; never commit keys
node cover-rebuild.mjs my.json stills
node cover-rebuild.mjs my.json clips
node cover-rebuild.mjs my.json poll     # repeat until every clip is saved
node cover-rebuild.mjs my.json build
```

Needs Node 18+, ffmpeg (`FFMPEG` env) and Chrome or Chromium (`CHROME` env). The default models are
google/nano-banana-3 for stills and kling-3 / gemini-omni-flash-1.2 for clips via the Sume API; swap the two fetch
calls to use another provider.

Covers, songs and the people on them belong to their owners. Bring your own assets, label the post as AI-generated,
and follow each platform's music rules.

MIT licensed.
