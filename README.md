# Import review

Run `npm ci` and `npm run dev`, then choose a CSV with a header row in the browser.
Use `import-data.csv` as an example. If it is missing, run
`node generate-data.mjs` from the project root to recreate the 200,000-row fixture.

The grid uses the file’s headers and preserves the source values. It checks
recognized customer columns when present and can filter to affected rows. Hover over a highlighted cell for its validation message.

## Important files

- [Design Document](DESIGN.md)
- [Screen recording](screen-recording.mp4)
