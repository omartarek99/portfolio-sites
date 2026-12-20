import json
STEPS=["ink","deep","core","bright","soft","mist"]
P=[
("glacier-blue","Glacier Blue","cool blue","0A1F44 0D3E7C 1579E6 5BAFF9 B9DEFF EAF6FF"),
("cherry-cola","Cherry Cola","dark red","2B010B 540012 8F001A D4193C FF6B7A FFE7EA"),
("pistachio","Pistachio","green","1B3B1A 2E5D2C 5B8F43 8FCF6A C7E9A5 F3FBE6"),
("lavender","Lavender","soft purple","4B2E83 6C44D9 9671F6 BCA6FF DDD0FF F5F2FF"),
("tropical-aqua","Tropical Aqua","aqua","004D4D 007E7A 00B3A6 34DCC7 A6F4EA E8FFFB"),
("ruby-red","Ruby Red","bold red","5B0A14 8F0417 E11D3A FF4757 FFA3AE FFE8EB"),
("desert-sand","Desert Sand","warm earthy","3E2A1F 6B4426 A0673A D9A870 F4D9B6 FFF6E8"),
("electric-cyan","Electric Cyan","bold cyan","001F2E 003E5C 007EA7 00C2FF 7BEFFF E6FCFF"),
("olive-luxe","Olive Luxe","rich olive","2B3A0A 4D6B17 7A9F2A B4D658 D9EC9A F5FAE6"),
("peach-sorbet","Peach Sorbet","soft peach","7A2E1E C24D33 FF7A59 FFA98A FFD6C2 FFF4EF"),
("rosewood","Rosewood","rich rose","4B0D1E 7A1F3D C2396B E96B98 F7B6C9 FFF1F5"),
("ice-lavender","Ice Lavender","soft lavender","2A1B4D 5B3FCB 8A6FFF B9A9FF E1D8FF F7F5FF"),
("indigo","Indigo (untitled in source)","indigo","1E1B4B 4338CA 6366F1 A5B4FC E0E7FF F8FAFF"),
]
data={}
for slug,name,mood,hx in P:
    c=["#"+h for h in hx.split()]
    assert len(c)==6
    data[slug]={"name":name,"mood":mood,**dict(zip(STEPS,c))}
json.dump(data,open("colors.json","w"),indent=2)
css=["/* Palettes from the user's colour-palette set. See COLORS.md. */",":root {"]
for s,d in data.items():
    for k in STEPS: css.append(f"  --{s}-{k}: {d[k]};")
    css.append("")
css[-1]="}"
open("colors.css","w").write("\n".join(css)+"\n")
md=["# Colour palettes","",
"Saved from the user's palette images. **When the user says \"use <name>\" for a UI, use that palette instead of default/generic colours.**","",
"## How to use","",
"- Every palette has 6 steps, darkest to lightest: `ink` (page/dark bg), `deep` (surfaces, dark UI), `core` (main brand/button), `bright` (hover, accents, highlights), `soft` (borders, tags, light accents), `mist` (light bg, text on dark).",
"- Dark UI: bg `ink`, surfaces `deep`, accent `core`/`bright`, text `mist`. Light UI: bg `mist`, text `ink`, accent `core`, borders `soft`.",
"- Two palettes may be combined (e.g. a neutral from one, accent from another) only if the user asks.",
"- Files: `colors.json` (data), `colors.css` (CSS variables `--<slug>-<step>`), this file.","",
"| Slug | Name | ink | deep | core | bright | soft | mist |","|---|---|---|---|---|---|---|---|"]
for s,d in data.items():
    md.append(f"| `{s}` | {d['name']} | "+" | ".join(f"`{d[k]}`" for k in STEPS)+" |")
md+=["","## Notes","",
"- The last image had no title; it is saved as `indigo`. Rename it if you have the real name.",
"- The source images repeat numbers 09 and 10; numbers are ignored, slugs are used instead.",
"- Hex values were read from the images by eye; if a swatch looks off, compare with the original."]
open("COLORS.md","w").write("\n".join(md)+"\n")
