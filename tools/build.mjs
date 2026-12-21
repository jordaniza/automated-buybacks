// From the repository root, run npm ci --prefix tools and then npm run build --prefix tools.
// Edit README.md for the prose. Keep the [Try the interactive simulation] paragraph
// and the desktop/mobile diagram pairs. The build writes a standalone index.html.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Markdown from "markdown-it";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
const data = (p, mime) =>
  "data:" +
  mime +
  ";base64," +
  fs.readFileSync(path.join(root, p)).toString("base64");
const svg = (p) => data(p, "image/svg+xml");
const text = read("README.md");
const articleTitle = text.match(/^# (.+)$/m)[1];
const scripts = ["auction-chart", "route", "simulation"]
  .map((name) => "<script>" + read("demo/" + name + ".js") + "</script>")
  .join("\n");
const sim = read("demo/index.html")
  .match(/<section id="simulation"[\s\S]*?<\/section>\s*<footer/)[0]
  .replace(/\s*<footer$/, "");
const md = new Markdown();
const escaped = (s) => md.utils.escapeHtml(s);
const slug = (s) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
// Give section titles stable links for navigation and printed page breaks.
md.renderer.rules.heading_open = (tokens, i) => {
  const title = tokens[i + 1].content;
  const id = slug(title);
  return "<" + tokens[i].tag + ' id="' + id + '">';
};
// The measurement sample travels with the HTML file, even if it is moved elsewhere.
md.renderer.rules.link_open = (tokens, i, options, env, self) => {
  const t = tokens[i],
    href = t.attrGet("href");
  if (href.endsWith(".csv")) {
    t.attrSet("download", path.basename(href));
    t.attrSet("href", data(href, "text/csv"));
  } else if (href.startsWith("https://")) {
    t.attrSet("target", "_blank");
    t.attrSet("rel", "noopener noreferrer");
  }
  return self.renderToken(tokens, i, options);
};
// Switch to the vertically composed diagrams on phones.
md.renderer.rules.image = (tokens, i) => {
  const t = tokens[i],
    p = t.attrGet("src");
  const mobile = svg(p.replace(".svg", "-mobile.svg"));
  return (
    "<picture" +
    (p.endsWith("/auction.svg") ? " data-auction" : "") +
    '><source media="screen and (max-width: 640px)" srcset="' +
    mobile +
    '"><img src="' +
    svg(p) +
    '" alt="' +
    escaped(t.content) +
    '"></picture>'
  );
};
// Replace the Markdown link to the simulation with the actual interactive section.
const article = md
  .render(text)
  .replace(/<h1 .*?<\/h1>/, "")
  .replace(
    /<p><picture data-auction>(.*?)<\/picture><\/p>/g,
    '<figure class="auction-fallback"><picture>$1</picture></figure>',
  )
  .replace(
    /<p><picture>(.*?)<\/picture><\/p>/g,
    "<figure><picture>$1</picture></figure>",
  )
  .replace(/<p><a href="\.\/index\.html#simulation">[\s\S]*?<\/p>/, () => sim)
  .replace(/<table>/g, '<div class="table-wrapper"><table>')
  .replace(/<\/table>/g, "</table></div>");
if (!article.includes('id="simulation"'))
  throw Error("Missing simulation marker");
const styles =
  read("demo/assets/tokens.css") +
  "\n" +
  read("demo/guide.css").replace(/assets\/(sora|manrope)\.woff2/g, (_, font) =>
    data("demo/assets/" + font + ".woff2", "font/woff2"),
  ) +
  "\n" +
  read("demo/auction-chart.css") +
  "\n" +
  read("demo/route.css") +
  "\n" +
  fs.readFileSync(new URL("article.css", import.meta.url), "utf8");
const licenses = ["sora", "manrope"]
  .map((font) => read("demo/assets/" + font + "-LICENSE.txt"))
  .join("\n");
const emblem = fs.readFileSync(new URL("cover.svg", import.meta.url), "utf8");
const next =
  '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M8 1v13m-5-5 5 5 5-5"/></svg>';
const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#0037d2">
  <title>${escaped(articleTitle)} | Aragon</title>
  <!-- Embedded font licenses
${licenses}
  -->
  <style>${styles}</style>
</head>
<body id="top">
  <header>
    <img width="122" height="32" alt="Aragon" src="${svg("demo/assets/ar-logo-blue.svg")}">
    <a href="#simulation">Try the simulation ${next}</a>
  </header>
  <main>
    <div class="cover">
      <div class="cover-inner">
        <div>
          <p class="label">Protocol guide</p>
          <h1>${escaped(articleTitle)}</h1>
        </div>
        ${emblem}
      </div>
    </div>
    <article>${article}</article>
  </main>
  <footer>
    <img width="122" height="32" alt="Aragon" src="${svg("demo/assets/ar-logo-blue.svg")}">
    <a href="#top">Back to top ${next}</a>
  </footer>
  ${scripts}
</body>
</html>
`;
fs.writeFileSync(path.join(root, "index.html"), html);
console.log("Built index.html from README.md");
