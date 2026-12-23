// Puts the Today screen of all five directions side by side. Run after the five generators and their PNGs.
import fs from 'node:fs'
import { HERE } from './lib.mjs'
import path from 'node:path'
const N = [['1-amphora', 'Amphora', 'Black-figure pottery'], ['2-mosaic', 'Mosaic', 'A floor of small stones'], ['3-cycladic', 'Cycladic', 'White stone, island sun'], ['4-shadow-theatre', 'Shadow theatre', 'Karagiozis puppets'], ['5-embroidery', 'Island embroidery', 'Cretan and Skyros thread']]
const dir = typeof HERE === 'string' ? HERE : path.dirname(new URL(import.meta.url).pathname.slice(1))
fs.writeFileSync(path.join(dir, 'overview.html'), `<!DOCTYPE html><html lang="en"><meta charset="utf-8"><title>Five Greek directions</title><style>*{box-sizing:border-box;margin:0}body{width:2130px;height:960px;background:#ddd6c9;color:#1d1a17;font-family:Commissioner,"Segoe UI",sans-serif;padding:24px 30px;display:flex;gap:30px}h2{font-size:24px;font-weight:600;line-height:30px}h2 b{font-size:30px;margin-right:8px}p{font-size:16px;line-height:22px;margin-bottom:10px}div>div{width:390px;height:844px;background-position:-30px -28px}</style>${N.map(([f, n, t], i) => `<div><h2><b>${i + 1}</b>${n}</h2><p>${t}</p><div style="background-image:url(greek-${f}.png)"></div></div>`).join('')}</html>`)
