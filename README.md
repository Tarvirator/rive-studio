# Rive Studio by Shahriar

A static gallery for Rive files. Every data binding in a file becomes a control visitors can play with.

## See it on your computer

```powershell
node serve.mjs
```

Then open http://localhost:4321. Opening `index.html` by double-clicking won't work, because browsers block file loading that way.

## Add or update a project

In Rive, export the file for runtime (`.riv`), then run:

```powershell
node add.mjs "C:\path\to\my-file.riv" "My project" "C:\path\to\picture.png"
```

The last file is what the home page shows: a picture, or a short looping `.mp4` or `.webm` clip. Make it square and about 1200 pixels wide, because it fills most of the screen. Without it, the home page plays the animation itself, including the Rive intro if the file has one.

Run it again with the same file name to replace the file with a newer export.

## Edit names, text and labels

Everything is in `projects.json`.

- `site`: the site `name`, the `byline` under it, the `intro` sentence on the first screen, and `creator` (shown on project pages when filled in).
- Each project: `title`, `description` (one short sentence, also shown on the home page), `tags`, `updated`, `thumbnail` (still picture), `clip` (looping video, shown instead of the picture), `tile` (a small square looping `.mp4`, about 400 pixels wide, for the moving tiles on the first screen, with a still picture of the same name ending in `.webp` next to it; without it the tile shows the `thumbnail`), `live` (`true` plays the animation itself on the home page; best for files without the Rive intro), `background` (the color behind the animation), `color` (the color of the whole screen on the home page, same as `background` if left out; both as `#rrggbb`; if a clip has its own background, use that same color, or a `.webm` clip with a transparent background) and `note` (a line above the controls).
- `controls` (optional) gives a binding a friendlier look. Use the exact property name from Rive:
  - `"label"`: the name to show.
  - `"options"`: turns a number into named buttons, such as `{ "0": "Idle", "1": "Happy" }`.
  - `"min"`, `"max"`, `"step"`: the slider range for a number without options (0 to 100 if left out).
  - `"hidden": true`: hides the control.
  - For a property inside a nested view model, write the path: `"parent/child"`.
- `presets` (optional): buttons that set several bindings at once. Add `cycle` to keep one of them moving, as Ava's Talking look does: `property`, the `values` to step through, and `every` (milliseconds per step).
- `start` (optional): values to set when the project opens, such as `{ "mood": 1 }`.
- `artboards` (optional): a list of artboard names in the file. Visitors get a button for each.
- `board` (optional): a page layout that shows all the `artboards` at once and opens first, as Industry Patterns does. It holds the `name` of its button, the `ratio` (width divided by height), the texts, and `controls` for each artboard.
- `app` (instead of `file`): the address of a page that runs the animation with its own code, such as `apps/yokoyoma/index.html`. Copy the whole page into a folder inside `apps`.
- `restartOnReset` (optional): `true` makes Reset restart the animation, for files with a state that nothing undoes.
- `artboard` and `stateMachine` (optional): used when the file's defaults aren't the ones you want.

Supported controls: number, true/false, text, color, enum, trigger, image, nested view models and lists.

## Change the code

After changing a script or style in `assets`, run `node stamp.mjs` before uploading. It gives those files a new address, so visitors never get a new page with an old script. Adding or editing projects does not need it.

## Put it online for free

It is plain files with no build step, so any static host works. The files to publish are `index.html`, `project.html`, `projects.json` and the folders `assets`, `apps`, `projects`, `thumbnails` and `vendor`.

- **GitHub Pages:** put this folder in a repository, then open Settings > Pages and publish from the main branch. `.gitignore` keeps your `.rev` files and the original exports out.
- **Netlify or Cloudflare Pages:** connect that repository and leave the build command empty. You can also upload a folder by hand; copy only the files listed above into it.

There is no download button. A technical visitor can still save a `.riv` file, because the browser has to load it to play it. Never put `.rev` source files in this folder's published files.
