// server/vite.ts
import express, { type Express } from "express";
import fs from "fs";
import path, { dirname } from "path";
import { fileURLToPath } from "url";
import { createServer as createViteServer, createLogger, type InlineConfig, type ConfigEnv } from "vite";
import { type Server } from "http";
import viteConfigModule from "../vite.config"; // your vite.config.ts default export
import { nanoid } from "nanoid";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const viteLogger = createLogger();

export function log(message: string, source = "express") {
  const formattedTime = new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });
  console.log(`${formattedTime} [${source}] ${message}`);
}

export async function setupVite(app: Express, server: Server) {
  // Build a minimal env for Vite's function config
  const env: ConfigEnv = {
    command: "serve",
    mode: process.env.NODE_ENV ?? "development",
  };

  // Load user vite config (handles async function or plain object)
  const userCfg =
    typeof viteConfigModule === "function"
      ? await viteConfigModule(env) // ✅ pass env here
      : (viteConfigModule as InlineConfig);

  const serverOptions = {
    middlewareMode: true as const,
    hmr: { server },
    allowedHosts: true as const,
  };

  const vite = await createViteServer({
    ...userCfg,
    configFile: false, // don't reload vite.config.ts, we supply it
    customLogger: {
      ...viteLogger,
      error: (msg, options) => {
        viteLogger.error(msg, options);
        process.exit(1);
      },
    },
    server: serverOptions,
    appType: "custom",
  });

  app.use(vite.middlewares);

  // Dev index.html handler
  app.use("*", async (req, res, next) => {
    const url = req.originalUrl;
    try {
      const clientTemplate = path.resolve(__dirname, "..", "client", "index.html");
      let template = await fs.promises.readFile(clientTemplate, "utf-8");

      // Bust cache for main.tsx in dev
      template = template.replace(
        `src="/src/main.tsx"`,
        `src="/src/main.tsx?v=${nanoid()}"`
      );

      const page = await vite.transformIndexHtml(url, template);
      res.status(200).set({ "Content-Type": "text/html" }).end(page);
    } catch (e) {
      vite.ssrFixStacktrace(e as Error);
      next(e);
    }
  });
}

export function serveStatic(app: Express) {
  // Candidate paths for built frontend
  const candidates = [
    path.resolve(__dirname, "../public"),       // bundled dist
    path.resolve(process.cwd(), "dist/public"), // project root
  ];

  const publicDir = candidates.find((p) => fs.existsSync(p));
  if (!publicDir) {
    throw new Error(
      `[serveStatic] dist/public not found. Did you run "npm run build"? Tried:\n${candidates.join("\n")}`
    );
  }

  app.use(express.static(publicDir));

  // SPA fallback
  app.use("*", (_req, res) => {
    res.sendFile(path.join(publicDir, "index.html"));
  });

  console.log("[serveStatic] Serving static from:", publicDir);
}
