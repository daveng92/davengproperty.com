#!/usr/bin/env python3
"""Build the stand-alone site for a development's own domain (e.g. wynwoodgrand-showflat.com) as an upload zip.

usage: python3 tools/build_standalone.py wynwood-grand https://wynwoodgrand-showflat.com/ <out folder> [<zip>]

It runs the release build without the briefing-deck images (except any listed in developerMaterials.publicUse),
moves the page to the site root, points canonical/og links at the domain, adds an og:image, robots.txt,
sitemap.xml and _headers, copies only the files the page uses, and zips it for Cloudflare Pages direct upload
(keep the zip under 3.8 MB so it can be attached through the browser).
"""
import os, re, shutil, subprocess, sys, zipfile, tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
slug, site, out = sys.argv[1], sys.argv[2].rstrip("/") + "/", os.path.abspath(sys.argv[3])
zpath = os.path.abspath(sys.argv[4]) if len(sys.argv) > 4 else out + ".zip"
tmp = tempfile.mkdtemp()
r = subprocess.run([sys.executable, "tools/build_project_page.py", slug, "--release", "--no-developer-images", "--out", tmp],
                   cwd=ROOT, capture_output=True, text=True)
print(r.stdout.strip().splitlines()[-1] if r.stdout.strip() else r.stderr)
if r.returncode:
    print(r.stdout, r.stderr); sys.exit(1)
shutil.rmtree(out, ignore_errors=True); os.makedirs(out)
html = open(os.path.join(tmp, slug, "index.html")).read()
old = f"https://davengproperty.com/{slug}/"
html = html.replace(f'href="{old}"', f'href="{site}"').replace(f'content="{old}"', f'content="{site}"').replace(f'"url": "{old}"', f'"url": "{site}"')
html = html.replace("Official floor plans, a 3D layout explorer", "The developer's floor plans, a 3D layout explorer")
poster = f"/projects/{slug}/marketing/flyover-poster.jpg"
if "og:image" not in html and os.path.exists(ROOT + poster):
    html = html.replace('<meta name="twitter:card" content="summary_large_image">',
                        f'<meta name="twitter:card" content="summary_large_image">\n<meta property="og:image" content="{site}{poster[1:]}">\n'
                        f'<meta name="twitter:image" content="{site}{poster[1:]}">')
open(os.path.join(out, "index.html"), "w").write(html)
os.makedirs(os.path.join(out, "thank-you"))
shutil.copy(os.path.join(tmp, slug, "thank-you", "index.html"), os.path.join(out, "thank-you", "index.html"))
# every local file the page refers to, plus what the scripts fetch at run time
refs = set(re.findall(r'["(\s](/(?:projects|shared|images)/[^"\')\s?#]+)', html))
for folder in (f"projects/{slug}/geometry", f"projects/{slug}/site"):
    for f in os.listdir(os.path.join(ROOT, folder)):
        if f.endswith((".json", ".webp")): refs.add(f"/{folder}/{f}")
for f in os.listdir(os.path.join(ROOT, "shared/floor-plan-viewer")):
    if f.endswith((".js", ".css")): refs.add(f"/shared/floor-plan-viewer/{f}")
for f in os.listdir(os.path.join(ROOT, "shared/floor-plan-viewer/vendor")):
    refs.add(f"/shared/floor-plan-viewer/vendor/{f}")
for f in ("site.js", "site.css"): refs.add(f"/shared/site-viewer/{f}")
for f in ("page.js", "page.css"): refs.add(f"/shared/new-launch/{f}")
missing = []
for ref in sorted(refs):
    src = ROOT + ref
    if os.path.isdir(src): continue
    if not os.path.exists(src): missing.append(ref); continue
    dst = out + ref; os.makedirs(os.path.dirname(dst), exist_ok=True); shutil.copy(src, dst)
# the intro video, smaller so the zip can be uploaded through the browser
vid = out + f"/projects/{slug}/marketing/flyover.mp4"
if os.path.exists(vid) and os.path.getsize(vid) > 1_500_000:
    small = vid + ".small.mp4"
    for p in (1, 2):
        cmd = ["ffmpeg", "-v", "error", "-y", "-i", vid, "-c:v", "libx264", "-preset", "slow", "-b:v", "520k", "-maxrate", "800k",
               "-bufsize", "1600k", "-pass", str(p), "-passlogfile", os.path.join(tmp, "fl"), "-an"]
        subprocess.run(cmd + (["-f", "mp4", os.devnull] if p == 1 else ["-pix_fmt", "yuv420p", "-movflags", "+faststart", small]), check=True)
    os.replace(small, vid)
open(os.path.join(out, "robots.txt"), "w").write(f"User-agent: *\nAllow: /\nDisallow: /thank-you/\nSitemap: {site}sitemap.xml\n")
open(os.path.join(out, "sitemap.xml"), "w").write(
    f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>{site}</loc></url></urlset>\n')
open(os.path.join(out, "_headers"), "w").write(
    "/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  X-Frame-Options: SAMEORIGIN\n"
    "/\n  Cache-Control: public, max-age=0, must-revalidate\n/thank-you/\n  Cache-Control: public, max-age=0, must-revalidate\n/projects/*\n  Cache-Control: public, max-age=3600\n/shared/*\n  Cache-Control: public, max-age=600\n")
if os.path.exists(zpath): os.remove(zpath)
with zipfile.ZipFile(zpath, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for d, _, fs in os.walk(out):
        for f in fs:
            z.write(os.path.join(d, f), os.path.relpath(os.path.join(d, f), out))
shutil.rmtree(tmp, ignore_errors=True)
n = sum(len(fs) for _, _, fs in os.walk(out))
print(f"{n} files, zip {os.path.getsize(zpath)/1048576:.2f} MiB -> {zpath}" + (f"\nnot found: {missing}" if missing else ""))
if os.path.getsize(zpath) > 3.8 * 1024 * 1024: print("WARNING: zip over 3.8 MB; it cannot be attached through the browser")
