---
name: album-cover-rebuild
description: Make an "AI making-of" Reel / TikTok for an ICONIC IMAGE - an album cover, a famous music photo, or an iconic music moment (a performance, award-show, video or studio moment). Open on the real image, push into the subject, flash into AI behind-the-scenes footage of the moment that was never filmed, tell one verified secret in short captions, then flash back to the real image. The song plays the whole time. Proven format (Ready to Die baby reel, Aluxe Room, Dec 2026).
triggers:
  - "rebuild an album cover", "rebuild an iconic moment / photo", "AI making-of", "behind the scenes of <cover / photo / moment>"
  - the weekly ICONIC REBUILD (Cover Rebuild Thursday) slot in a posting calendar
  - commenters asking "do <album / moment> next" on an earlier rebuild
version: 1.1 (2026-12-11) - widened from album covers to any iconic image or moment
license: MIT
requires:
  - Node 18+ (global fetch), ffmpeg, Chrome or Chromium (captions are rendered as transparent PNGs)
  - An image model that takes reference images (default google/nano-banana-3 via Sume) and an image-to-video model (default kling-3 / gemini-omni-flash-1.2 via the Sume video router). Any provider works if you swap the two fetch calls.
---

# Iconic Rebuild (album covers, famous photos, iconic moments) - AI making-of reel

The source does NOT have to be an album cover. Anything people recognise in one frame works the same way:
- **Album cover** - Ready to Die, Illmatic, Nevermind. The "shoot" is the photo session.
- **Famous music photo** - a press, magazine or candid photo everyone has seen (Gordon Parks' "A Great Day in
  Hip Hop" group shot, a classic magazine cover, a famous studio or backstage photo). The "shoot" is the moment the photo
  was taken.
- **Iconic moment** - a performance, award show, music video or studio moment (a famous stage entrance, a viral
  award-show moment, a landmark video scene, the session where a classic was recorded). Use one still frame of it
  as the hero image; the AI footage shows what was happening around it, just before and just after.
In the config, `hero` is the real image (any aspect ratio, `cover` still works) and `focus` is the subject's
centre on that image. Wording below says "cover" for short; read it as "the iconic image".

## Why it works
- The first frame is a cover everyone already knows, so people stop before reading anything.
- The reel promises a secret ("the baby wasn't Biggie") and pays it off with one real fact per shot.
- It ends where it started, on the cover, so the loop is seamless and rewatches count.
- The closing question ("What cover should we rebuild next?" or "What moment should we rebuild next?") turns the comments into the next post ideas.

## Structure (about 20-24 s, 9:16, 1080x1920)
| Time | Shot | How |
|---|---|---|
| 0-1.5 s | Real cover, full frame on white, slow 1.0 to 1.06 zoom | ffmpeg zoompan on the cover |
| 1.5-2.6 s | Fast eased push into the subject, ends in a white strobe flash | zoompan to the focus point + white fade |
| 2.6-7.6 s | The cover "comes alive": sepia still blooms into colour, camera pulls back to reveal the shoot | image-to-video from a clean 9:16 plate of the cover subject |
| about 7.6-12.9 s | 2 short BTS shots (close-up, over the photographer's shoulder), 2-3 s each, white flash cuts | image-to-video from likeness stills |
| about 12.9-17.6 s | Push back in, crew slides away, colour drains to sepia, white flash | image-to-video with the plate as end frame |
| last 4.3 s | Pull back out from the subject to the full real cover and hold it | zoompan in reverse |

Captions: 2 lines each, uppercase, black bar text; the closing question is pink with a small "COMMENT BELOW" tag.
One fact per caption, about 6 words a line at most. Put every caption at the top or lower third, NEVER over the face.

## Steps
1. Pick the cover (see "Choosing a cover"). Find ONE verified secret: who the person really is, what they were paid,
   where it was shot, what almost became the cover. Confirm it on 2 reputable sources (major newspaper, Billboard,
   Rolling Stone, XXL, the photographer or artist on record). Never invent facts, names or numbers.
2. Get the assets: the cover image (1000px or larger), the song audio (the hook or the best-known part), and
   3 reference images at public URLs: (a) a tight crop of the subject's face, (b) the subject on a clean 9:16
   white/neutral plate with no text (extend the cover with image editing), (c) the full cover.
3. Copy `examples/ready-to-die.json`. Rewrite `subject` as a likeness spec (below), the stills, clips and captions,
   and set `focus` to the subject's centre on the square cover (0-1, x then y).
4. `node cover-rebuild.mjs my.json stills` makes 2 takes per still. Look at every take. Keep the ones where face,
   hair, build and expression match the cover; regenerate the rest. For the over-the-shoulder still, pass the wide
   still as a reference so the photographer is the SAME person in every shot (`"refs": ["still:widea", ...]`).
5. Point each clip at the chosen takes (`"image": "still:closea"`), run `clips`, then `poll` until every clip is
   saved (kling-3 usually takes 3-6 min).
6. Check every clip frame by frame. Set each timeline `in`/`out` to the window where the face holds and nothing warps
   (usually 2-3 s of a 5 s clip). Then run `build`.
7. Run the QA checklist, then post (see "Posting").

## Likeness spec - the part that makes or breaks it
Write the subject as a checklist, not a mood. Name: age and build, skin, hair shape and SIZE relative to the face,
face shape, nose, eyes, mouth, expression, pose copied from the cover, clothing. Add the NOTs you saw in bad takes
("NOT smiling, mouth closed", "no freckles", "NOT a tall afro"). Repeat the expression lock in every video prompt
(`keep`) and ask for tiny movements only (blink, breath, small head tilt); big motion is where the face drifts.
Always pass the face crop + clean plate + cover as references. Use kling-3 for face-critical shots: it held the face
better than gemini, and gemini rejected some close-ups of a child under its content policy.

## Choosing the image (cover, photo or moment)
Good: one clear human subject or scene, instantly recognised, with a real story behind it. Covers: Ready to Die,
Illmatic, Nevermind, Get Rich or Die Tryin', The Chronic, Born in the U.S.A. Photos and moments: a famous backstage
or studio photo, a landmark performance or award-show moment, an iconic music-video scene. Rotate eras, genres and
the three types (cover / photo / moment) so the series doesn't feel like one trick.
Skip: images that are only typography or abstract art (nothing to "shoot"), anything whose story is a death, a
crime, an injury or a court case, private or paparazzi moments of real people, and anything that would need sexual
or violent imagery. For moments with adult public figures, the AI footage recreates the scene around the known
image only; never put words in their mouths or show them doing something that didn't happen.
For a moment, the audio can be the song performed or the track tied to it; still keep the song the whole way.

## QA checklist before posting
- [ ] Opens and closes on the real cover; white flash on every cut into and out of the AI footage.
- [ ] No caption covers the face in any frame (the build writes qa-sheet.jpg, a frame every 0.5 s).
- [ ] No black frames, garbled text, extra fingers or face morphs; the subject never smiles if the cover doesn't.
- [ ] Every on-screen fact is in your 2-source notes. No branding added over the cover itself.
- [ ] Audio plays the whole way and fades over the last 1.4 s, loudness about -14 LUFS.
- [ ] ffprobe shows 1080x1920, video + audio, 18-25 s.

## Posting
- Caption: the secret in line 1, the full story in 3-4 sentences, "We rebuilt what that shoot could have looked
  like with AI", the sources named, the comment question, then your normal call to action and 5-8 hashtags
  (artist, album, #albumcover, #hiphophistory, an era tag, a location tag).
- Turn ON the platform's AI-generated content label (TikTok "AI-generated content", Instagram "AI info").
- Long stretches of a commercial song can get a post muted; use the platform's music library version when you can.
- Reply to the top "do X next" comments and use them to pick the next cover.

## Rights and safety
The real cover and the song belong to their owners. This format is commentary / music history, which is how
accounts commonly use it, but that is not a legal guarantee: follow each platform's music rules and take a post
down if a rights holder asks. The AI subject recreates the cover photo; never present AI footage of a real adult
public figure as real. Children stay in the same outfit as the cover and are never sexualised.

## Files
- `cover-rebuild.mjs` - stills / clips / poll / build commands, all config driven.
- `examples/ready-to-die.json` - the config behind the original reel (replace the `<...>` URLs with your own).

## Known issues
- AI shots come out in colour while older covers are sepia. The white flashes hide it, or set `"grade"` to a warmer
  ffmpeg filter.
- Hair volume tends to grow between generations. Give the size in face-widths and reject takes that drift.
- Never paste API keys into chat or commit them. Use SUME_API_KEY or a gitignored key file (`keyFile`).
