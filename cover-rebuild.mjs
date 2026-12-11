// Iconic Rebuild (album covers, famous photos, iconic moments) - AI "making-of" reel pipeline (config driven).
// Format: open on the real iconic image -> push into the subject -> white strobe flash -> AI behind-the-scenes
// footage of the moment (image-to-image stills -> image-to-video clips) with verified-fact captions ->
// flash back -> hold the real image. The song or the moment's own audio plays the whole way through.
// Config: "hero" (or legacy "cover") = the real image, any aspect ratio; "focus" = subject centre on that image.
//
// Usage (Node 18+, ffmpeg, Chrome/Chromium for captions):
//   node cover-rebuild.mjs <config.json> stills [shotName ...]   generate likeness stills (Sume nano-banana-3)
//   node cover-rebuild.mjs <config.json> clips                    submit image-to-video jobs (Sume video router)
//   node cover-rebuild.mjs <config.json> poll                     poll jobs, download finished clips
//   node cover-rebuild.mjs <config.json> build                    assemble the 9:16 reel + cover jpg + QA sheet
//
// Env: SUME_API_KEY (or config.keyFile), FFMPEG (path to ffmpeg), CHROME (path to chrome/chromium).
// Everything is written next to the config file (assets/ and build/). Never commit keys or copyrighted media.
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { pathToFileURL } from 'url';

const [cfgPath, cmd = 'build', ...rest] = process.argv.slice(2);
if (!cfgPath) { console.log('usage: node cover-rebuild.mjs <config.json> stills|clips|poll|build'); process.exit(1); }
const CFG = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
const DIR = path.dirname(path.resolve(cfgPath));
const rel = (p) => (path.isAbsolute(p) ? p : path.join(DIR, p));
const ASSETS = rel(CFG.assetsDir || 'assets');
const WORK = rel(CFG.workDir || 'build');
fs.mkdirSync(ASSETS, { recursive: true });
fs.mkdirSync(WORK, { recursive: true });
const API = CFG.apiBase || 'https://api.sume.com/v1';

function apiKey() {
  if (process.env.SUME_API_KEY) return process.env.SUME_API_KEY.trim();
  if (CFG.keyFile && fs.existsSync(rel(CFG.keyFile))) return fs.readFileSync(rel(CFG.keyFile), 'utf8').trim();
  throw new Error('No Sume key: set SUME_API_KEY or config.keyFile');
}
const H = () => ({ Authorization: 'Bearer ' + apiKey(), 'Content-Type': 'application/json' });
const fill = (s) => String(s || '').replaceAll('{SUBJECT}', CFG.subject || '').replaceAll('{LOOK}', CFG.look || '');
const readUrl = (name) => fs.readFileSync(path.join(ASSETS, name + '.url'), 'utf8').trim();
const resolveRef = (r) => (r && r.startsWith('still:') ? readUrl(r.slice(6)) : r);

// ---------------------------------------------------------------- stills (image-to-image likeness)
async function stills(only) {
  const refs = (CFG.refUrls || []).filter(Boolean);
  const takes = CFG.takes || ['a', 'b'];
  const jobs = [];
  for (const [name, shot] of Object.entries(CFG.stills || {})) {
    if (only.length && !only.includes(name)) continue;
    const prompt = fill(typeof shot === 'string' ? shot : shot.prompt);
    const shotRefs = (typeof shot === 'object' && shot.refs ? shot.refs.map(resolveRef) : refs);
    for (const take of takes) jobs.push((async () => {
      const body = { model: CFG.imageModel || 'google/nano-banana-3', prompt, aspect_ratio: '9:16', resolution: '2K', output_format: 'jpeg', n: 1,
        person_generation: 'allow_all', input_references: shotRefs.map((url) => ({ type: 'image_url', image_url: { url } })), mode: 'sync', wait_timeout_seconds: 30 };
      const r = await fetch(API + '/images', { method: 'POST', headers: { ...H(), 'Idempotency-Key': `${CFG.slug}-still-${name}-${take}` }, body: JSON.stringify(body) });
      const t = await r.text();
      fs.writeFileSync(path.join(ASSETS, name + take + '.json'), t);
      let url = null; try { const j = JSON.parse(t); url = j.data?.[0]?.url || j.data?.result?.data?.[0]?.url || null; } catch {}
      if (url) {
        fs.writeFileSync(path.join(ASSETS, name + take + '.jpg'), Buffer.from(await (await fetch(url)).arrayBuffer()));
        fs.writeFileSync(path.join(ASSETS, name + take + '.url'), url);
      }
      console.log(name + take, r.status, url || t.slice(0, 400));
    })());
  }
  await Promise.all(jobs);
}

// ---------------------------------------------------------------- clips (image-to-video)
async function clips() {
  for (const [name, c] of Object.entries(CFG.clips || {})) {
    const f = path.join(ASSETS, 'clip-' + name + '.job.json');
    if (fs.existsSync(f)) { console.log(name, 'already submitted'); continue; }
    const model = c.model || 'kling-3';
    const body = { aspect_ratio: '9:16', model, duration: c.duration || 5, image_url: resolveRef(c.image),
      prompt: fill(c.prompt) + ' ' + (CFG.keep || '') + ' ' + (CFG.style || '') };
    if (c.end_image) body.end_image_url = resolveRef(c.end_image);
    if (model.startsWith('gemini')) { body.generate_audio = true; body.resolution = c.resolution || '720p'; }
    const r = await fetch(API + '/video-router/generate', { method: 'POST', headers: { ...H(), 'Idempotency-Key': `${CFG.slug}-clip-${name}-1` }, body: JSON.stringify(body) });
    const t = await r.text();
    console.log(name, r.status, r.status < 300 ? 'submitted' : t.slice(0, 400));
    if (r.status < 300) fs.writeFileSync(f, t);
  }
}
async function poll() {
  let pending = 0;
  for (const name of Object.keys(CFG.clips || {})) {
    const f = path.join(ASSETS, 'clip-' + name + '.job.json');
    const mp4 = path.join(ASSETS, 'clip-' + name + '.mp4');
    if (!fs.existsSync(f)) { console.log(name, 'not submitted'); continue; }
    if (fs.existsSync(mp4)) { console.log(name, 'have mp4'); continue; }
    const j = JSON.parse(fs.readFileSync(f, 'utf8')).data;
    const s = await (await fetch(j.status_url, { headers: H() })).json();
    const st = String((s.data && (s.data.job?.status || s.data.status)) || s.status).toLowerCase();
    const why = JSON.stringify(s).match(/"public_reason":"[^"]+"/);
    console.log(name, st, why ? why[0] : '');
    if (st === 'completed') {
      const res = JSON.stringify(await (await fetch(j.result_url, { headers: H() })).json());
      const m = res.match(/https:\/\/[^"]+\.mp4[^"]*/) || res.match(/https:\/\/media\.sume\.com\/[^"]+/);
      if (m) { fs.writeFileSync(mp4, Buffer.from(await (await fetch(m[0])).arrayBuffer())); console.log(name, 'saved'); }
    } else if (!['failed', 'canceled', 'cancelled'].includes(st)) pending++;
  }
  console.log('pending=' + pending);
}

// ---------------------------------------------------------------- build (ffmpeg + headless Chrome captions)
function build() {
  const FF = process.env.FFMPEG || CFG.ffmpeg || 'ffmpeg';
  const CHROME = process.env.CHROME || CFG.chrome || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const W = 1080, Hh = 1920, FPS = 30;
  const OUT = rel(CFG.output || 'build/reel.mp4');
  const ff = (args) => execFileSync(FF, ['-nostdin', '-hide_banner', '-loglevel', 'error', '-y', ...args], { cwd: WORK, stdio: ['ignore', 'inherit', 'inherit'] });
  const u = (p) => pathToFileURL(p).href;
  const ENC = ['-an', '-c:v', 'libx264', '-crf', '15', '-preset', 'fast', '-pix_fmt', 'yuv420p', '-r', String(FPS)];

  // the real iconic image (album cover, famous photo or a frame from a famous moment), any aspect ratio,
  // fitted inside a 9:16 canvas on `background` (default white), 2x supersampled so the zooms stay sharp
  const HERO = rel(CFG.hero || CFG.cover);
  const BG = CFG.background || 'white';
  const FIT = path.join(WORK, 'hero-fit.png'), CANVAS = path.join(WORK, 'canvas.png');
  ff(['-i', HERO, '-vf', `scale=${2 * W}:${2 * Hh}:force_original_aspect_ratio=decrease:flags=lanczos`, FIT]);
  const ihdr = fs.readFileSync(FIT); // PNG IHDR: width at byte 16, height at byte 20
  const iw = ihdr.readUInt32BE(16), ih = ihdr.readUInt32BE(20);
  const ox = Math.floor((2 * W - iw) / 2), oy = Math.floor((2 * Hh - ih) / 2);
  ff(['-i', FIT, '-vf', `pad=${2 * W}:${2 * Hh}:${ox}:${oy}:color=${BG}`, CANVAS]);
  // focus point given on the source image (0-1, x then y) -> convert to canvas coords
  const [fxImg, fyImg] = CFG.focus || [0.5, 0.5];
  const FOCUS = [(ox + fxImg * iw) / (2 * W), (oy + fyImg * ih) / (2 * Hh)];
  const C = { center: [0.5, 0.5], focus: FOCUS };
  const flashOut = (st, d) => `,fade=t=out:st=${st}:d=${d}:color=white`;
  const flashIn = (d) => `,fade=t=in:st=0:d=${d}:color=white`;

  const segs = [];
  (CFG.timeline || []).forEach((s, i) => {
    const name = `s${i}.mp4`;
    let fades = '';
    if (s.flashIn) fades += flashIn(s.flashIn);
    if (s.type === 'cover' || s.type === 'hero') {
      const n = Math.round(s.dur * FPS);
      if (s.flashOut) fades += flashOut((s.dur - s.flashOut).toFixed(3), s.flashOut);
      const p = `(1-cos(PI*min(on/${n - 1},1)))/2`;
      const c0 = C[s.from || 'center'], c1 = C[s.to || s.from || 'center'];
      const z = `${s.z0}+(${s.z1 - s.z0})*${p}`;
      const cx = `${c0[0]}+(${c1[0] - c0[0]})*${p}`, cy = `${c0[1]}+(${c1[1] - c0[1]})*${p}`;
      const vf = `zoompan=z='${z}':x='max(0,min(iw-iw/zoom,iw*(${cx})-iw/zoom/2))':y='max(0,min(ih-ih/zoom,ih*(${cy})-ih/zoom/2))':d=${n}:s=${W}x${Hh}:fps=${FPS},setsar=1${fades}`;
      ff(['-loop', '1', '-framerate', String(FPS), '-i', CANVAS, '-frames:v', String(n), '-vf', vf, ...ENC, name]);
      segs.push([name, s.dur]);
    } else {
      const dur = s.out - s.in;
      if (s.flashOut) fades += flashOut((dur - s.flashOut).toFixed(3), s.flashOut);
      const grade = CFG.grade || 'eq=saturation=0.92:contrast=1.03,noise=alls=6:allf=t';
      ff(['-ss', String(s.in), '-t', String(dur), '-i', path.join(ASSETS, s.src),
        '-vf', `scale=${W}:${Hh}:flags=lanczos,setsar=1,fps=${FPS},${grade}${fades}`, ...ENC, name]);
      segs.push([name, dur]);
    }
  });
  fs.writeFileSync(path.join(WORK, 'list.txt'), segs.map(([f]) => `file '${f}'`).join('\n'));
  ff(['-f', 'concat', '-safe', '0', '-i', 'list.txt', ...ENC, 'base.mp4']);
  const starts = []; let acc = 0; for (const [, d] of segs) { starts.push(acc); acc += d; }
  const DUR = acc;

  // captions: black bar text, pink for the comment question; positions keep clear of the subject's face
  const font = CFG.font ? `@font-face { font-family: Cap; src: url(${u(rel(CFG.font))}); font-weight: 100 900 }` : '';
  const CSS = `${font}
* { box-sizing: border-box; margin: 0; padding: 0 }
html, body { width: ${W}px; height: ${Hh}px; overflow: hidden; background: transparent }
.head { position: absolute; left: 60px; right: 60px; text-align: center }
.head span { display: inline; background: #000; color: #fff; font: 900 50px/1.36 Cap, 'Arial Black', sans-serif; text-transform: uppercase;
  letter-spacing: .5px; padding: 5px 16px; -webkit-box-decoration-break: clone; box-decoration-break: clone }
.head.pink span { background: #FF2E88; color: #000 }
.tag { position: absolute; left: 0; right: 0; text-align: center }
.tag span { display: inline-block; background: #3DFFC5; color: #000; font: 900 28px/1 Cap, 'Arial Black', sans-serif; letter-spacing: 4px; padding: 10px 18px }`;
  const POS = { top: CFG.captionTop || 250, low: CFG.captionLow || 1430 };
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const caps = (CFG.captions || []).map((c, i) => {
    const top = typeof c.pos === 'number' ? c.pos : POS[c.pos || 'top'];
    const lines = c.lines.map((l) => `<span>${esc(l)}</span>`).join('<br>');
    let body = `<div class="head ${c.pink ? 'pink' : ''}" style="top:${top}px">${lines}</div>`;
    if (c.tag) body = `<div class="tag" style="top:${top - 70}px"><span>${esc(c.tag)}</span></div>` + body;
    const hp = path.join(WORK, `cap${i}.html`), png = path.join(WORK, `cap${i}.png`);
    fs.writeFileSync(hp, `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body>${body}</body></html>`);
    execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files', '--force-device-scale-factor=1',
      `--window-size=${W},${Hh}`, '--virtual-time-budget=3000', '--default-background-color=00000000', '--screenshot=' + png, u(hp)], { stdio: 'ignore' });
    const a = starts[c.seg] + (c.from || 0);
    const b = c.to === undefined ? starts[c.seg] + segs[c.seg][1] : starts[c.seg] + c.to;
    return [png, a, b];
  });

  const inputs = ['-i', 'base.mp4', '-ss', String(CFG.audioStart || 0), '-i', rel(CFG.audio)];
  caps.forEach(([png]) => inputs.push('-loop', '1', '-i', png));
  let g = '[0:v]null[v0]';
  caps.forEach(([, a, b], i) => { g += `;[v${i}][${i + 2}:v]overlay=0:0:enable='between(t,${a.toFixed(3)},${(b - 0.02).toFixed(3)})':shortest=1[v${i + 1}]`; });
  g += `;[v${caps.length}]trim=duration=${DUR.toFixed(3)},setpts=PTS-STARTPTS[vo]`;
  g += `;[1:a]atrim=duration=${DUR.toFixed(3)},asetpts=PTS-STARTPTS,afade=t=in:d=0.08,afade=t=out:st=${(DUR - 1.4).toFixed(3)}:d=1.4,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=44100,aformat=channel_layouts=stereo[ao]`;
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  ff([...inputs, '-filter_complex', g, '-map', '[vo]', '-map', '[ao]', '-t', DUR.toFixed(3), '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-maxrate', '9M',
    '-bufsize', '18M', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-r', String(FPS), '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', OUT]);
  ff(['-ss', '0.5', '-i', OUT, '-frames:v', '1', '-q:v', '2', OUT.replace(/\.mp4$/, '-cover.jpg')]);
  ff(['-i', OUT, '-vf', 'fps=2,scale=180:320,tile=12x4', '-frames:v', '1', path.join(WORK, 'qa-sheet.jpg')]);
  console.log('REEL=' + OUT, 'dur=' + DUR.toFixed(2), 'starts=' + starts.map((x) => x.toFixed(2)).join(','), 'qa=' + path.join(WORK, 'qa-sheet.jpg'));
}

if (cmd === 'stills') await stills(rest);
else if (cmd === 'clips') await clips();
else if (cmd === 'poll') await poll();
else if (cmd === 'build') build();
else { console.log('unknown command ' + cmd); process.exit(1); }
