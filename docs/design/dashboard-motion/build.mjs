// Build the standalone comparison using the project's real dashboard components.
// The three source substitutions apply in memory, exclusively to this bundle.
import { createRequire } from "node:module";
import { copyFile, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const esbuild = require(process.env.CASEFLOW_DEMO_ESBUILD || "esbuild");
const preview = dirname(fileURLToPath(import.meta.url));
const frontend = resolve(preview, "../../../frontend");
const source = join(frontend, "src");
const staticFiles = join(frontend, ".next/dev/static");
const chunks = join(staticFiles, "chunks");
const styles = (await readdir(chunks)).find(
  (name) => name.startsWith("[root-of-the-server]") && name.endsWith(".css"),
);
if (!styles) throw new Error("Open the local CaseFlow home page to produce its development stylesheet.");

const css = await readFile(join(chunks, styles), "utf8");
const fonts = new Set([...css.matchAll(/\.\.\/media\/([\w.-]+\.woff2)/g)].map(([, font]) => font));
await mkdir(join(preview, "fonts"), { recursive: true });
await Promise.all(
  [...fonts].map((font) => copyFile(join(staticFiles, "media", font), join(preview, "fonts", font))),
);
await writeFile(
  join(preview, "caseflow.css"),
  css.replaceAll("../media/", "./fonts/") +
    '\n:root{--font-heading:"Newsreader",Georgia,serif;--font-body:"Inter",system-ui,sans-serif;--font-mono:"JetBrains Mono",monospace}\n',
);

function replace(contents, target, replacement) {
  if (!contents.includes(target))
    throw new Error("Dashboard demo insertion point moved: " + target.slice(0, 70));
  return contents.replace(target, replacement);
}
const edits = new Map([
  [
    join(source, "components/app/dashboard-home.tsx"),
    (contents) => {
      contents = replace(
        contents,
        'from "@/components/dashboard/dashboard-card"',
        'from "' + join(preview, "interactions") + '"',
      );
      contents = replace(contents, "import { DashboardCard }", "import { MotionCard as DashboardCard }");
      contents = replace(
        contents,
        "        <TodayBanner",
        '        <div id="preview-today"><TodayBanner',
      );
      contents = replace(
        contents,
        '        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">',
        '        <div id="preview-activity" data-scroll-reveal="" className="grid grid-cols-1 gap-5 lg:grid-cols-3">',
      );
      return replace(
        contents,
        "secondary={config.secondary}\n        />",
        "secondary={config.secondary}\n        /></div>",
      );
    },
  ],
  [
    join(source, "components/analytics/analytics-panel.tsx"),
    (contents) => {
      const start = contents.indexOf("function Panel(");
      const end = contents.indexOf("function Loading()", start);
      if (start === -1 || end === -1) throw new Error("Analytics panel insertion point moved");
      contents =
        contents.slice(0, start) +
        'import { MotionPanel as Panel } from "' +
        join(preview, "interactions") +
        '";\n\n' +
        contents.slice(end);
      contents = replace(
        contents,
        '<section aria-labelledby="analytics-title"',
        '<section id="preview-analytics" aria-labelledby="analytics-title"',
      );
      return replace(
        contents,
        '    <div className={cn("space-y-5", fetching',
        '    <div data-analytics-loaded="" className={cn("space-y-5", fetching',
      );
    },
  ],
]);

await esbuild.build({
  entryPoints: [join(preview, "preview.tsx")],
  outfile: join(preview, "bundle.js"),
  absWorkingDir: frontend,
  nodePaths: [join(frontend, "node_modules")],
  tsconfigRaw: { compilerOptions: { jsx: "react-jsx" } },
  alias: {
    "@": source,
    "next/link": join(preview, "preview-link.tsx"),
    react: join(frontend, "node_modules/react"),
    "react-dom": join(frontend, "node_modules/react-dom"),
  },
  define: { "process.env.NODE_ENV": '"production"' },
  bundle: true,
  minify: true,
  legalComments: "eof",
  plugins: [
    {
      name: "local-dashboard-comparison",
      setup(build) {
        build.onResolve({ filter: /^@\/lib\/api$/ }, () => ({ path: join(preview, "mock-api.ts") }));
        build.onLoad({ filter: /(?:dashboard-home|analytics-panel)\.tsx$/ }, async ({ path }) => {
          const edit = edits.get(path);
          if (!edit) return;
          return {
            contents: edit(await readFile(path, "utf8")),
            loader: "tsx",
            resolveDir: dirname(path),
          };
        });
      },
    },
  ],
});
