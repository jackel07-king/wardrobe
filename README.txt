ATELIER - install steps (Android + Chrome)

1. Upload ALL files in this folder to free HTTPS hosting, keeping them together:
   - Netlify: go to app.netlify.com/drop and drag the unzipped folder in.
   - or GitHub Pages: put the files in a repo and enable Pages.
2. Open your site's address in Chrome on your Android phone.
3. Chrome menu (three dots) > Install app (or Add to Home screen > Install).
4. Open the installed app once. Now when you tap Share on a product page in Chrome,
   "Atelier" appears in the share list. The link opens the import form automatically.

Notes
- Everything is saved on your phone (browser storage), not in the cloud. Clearing site data erases it.
- AI is optional: Profile > AI, paste your Claude API key (console.anthropic.com).
  The key stays on your phone and is sent only to Anthropic. Without it, tagging is manual
  and outfits are rule-based.
- Share target only works on Android Chrome once the app is installed. It needs HTTPS hosting.
- Store product photos still can't be pulled automatically: save the image and upload it.

Updating an existing install (GitHub Pages)
- Upload every file in this folder to the top level of the SAME repository (Add file > Upload files),
  replacing the old ones, then Commit. No subfolders are needed.
- Saved items live in the browser for your site's address; a new address starts empty.
- Open the app once while online and add a photo, so the cut-out engine is saved for offline use.

Third-party parts
- silueta.part*: U^2-Net based model (Apache-2.0), distributed by the rembg project.
- ort*: ONNX Runtime Web 1.20.1 (MIT), Microsoft.

See SETUP.md for product sources, feedback and the admin page.
