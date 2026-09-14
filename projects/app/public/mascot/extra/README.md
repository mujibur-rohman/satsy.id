# Satsy: six additional mascot poses

Generated with the built-in image generation tool using the existing
`../product.png` as the character reference. Original selected PNGs and WebP
copies are provided. WebP uses quality 90 with alpha quality 100 and keeps
the original dimensions. Existing mascot assets are unchanged.

| Pose | PNG | WebP |
| --- | --- | --- |
| Mencari file | [PNG](searching.png) | [WebP](searching.webp) |
| Membawa foto | [PNG](photos.png) | [WebP](photos.webp) |
| Mengolah PDF | [PNG](pdf.png) | [WebP](pdf.webp) |
| Mengunduh video | [PNG](downloading.png) | [WebP](downloading.webp) |
| Menjaga data | [PNG](security.png) | [WebP](security.webp) |
| Menjawab pertanyaan | [PNG](help.png) | [WebP](help.webp) |

## Final generation prompts

For searching, photos, and PDF, combine this prefix, the pose, and the suffix:

Prefix: Generate a new pose of the referenced Satsy squirrel mascot. Preserve
its orange fur, cream belly and muzzle, enormous brown eyes, pink cheeks, brown
outlines, 2D cartoon style and full curled tail.

- Searching: Holding a magnifying glass and an orange file folder, curious happy expression.
- Photos: Holding two printed landscape photos of a beach and mountains, cheerful proud smile.
- PDF: Holding a neat stack of paper documents joined with an orange binder clip, focused happy smile.

Suffix: Single full body character isolated, transparent background PNG with
alpha transparency. Entire figure visible. No text.

For security and help, use this prefix followed by the pose:

Create one new standalone full-body Satsy mascot pose matching supplied reference
exactly: cute 2D orange squirrel, cream muzzle belly inner ears curled bushy tail,
huge dark brown glossy eyes, pink cheeks, thick brown outlines, same proportions
and colors. Single character, complete tail and feet visible, square 1024x1024
composition. Output transparent PNG with an alpha channel and background removed.
No checkerboard drawn into the image, no solid background, no shadow, no words.

- Security: Hugging a cream shield with thick orange border and a simple mint green checkmark in its center. Warm confident smile, reassuring posture.
- Help: Raising one paw with one finger up as if explaining something, other paw holds a small cream speech bubble containing three orange dots. Cheerful helpful expression.

Downloader prompt:

Create one new pose of Satsy, exactly matching this reference squirrel's 2D
cartoon identity, orange fur, cream muzzle and belly, enormous dark brown eyes,
pink cheeks, curled orange and cream tail, thick dark brown outlines. Full body,
complete tail and all props in frame, 10% margins, centered square image. Plain
solid white background with NO checkerboard, no texture, no shadow. No words or
letters. Holding a smartphone with a simple orange downward arrow entering a
tray on screen, proudly pointing to the screen with other paw. Happy smile.

The selected downloader output includes real alpha transparency, verified before
export. Early outputs with baked-in backgrounds were discarded from this asset set.
