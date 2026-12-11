import "dotenv/config";
import express from "express";
import http from "http";

import { store } from "./config/store";

import analyticsRoutes from "./routes/analyticsRoutes";
import authRoutes from "./routes/authRoutes";
import branchRoutes from "./routes/branchRoutes";
import callRoutes from "./routes/callRoutes";
import departmentRoutes from "./routes/departmentRoutes";
import employeeRoutes from "./routes/employeeRoutes";
import followUpRoutes from "./routes/followUpRoutes";
import leadRoutes from "./routes/leadRoutes";
import notificationRoutes from "./routes/notificationRoutes";
import settingsRoutes from "./routes/settingsRoutes";

import { initSocketServer } from "./socket";
import { sanitizeRequestMiddleware } from "./utils/security";

const PORT = Number(process.env.PORT) || 5000;

function normalizeOrigin(origin: string): string {
  return origin.trim().replace(/\/+$/, "");
}

function getAllowedOrigins(): string[] {
  const configuredOrigins = [
    process.env.CLIENT_URL || "",
    process.env.ALLOWED_ORIGINS || "",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
  ];

  return configuredOrigins
    .flatMap((value) => value.split(","))
    .map(normalizeOrigin)
    .filter(Boolean);
}

async function startServer() {
  await store.init();

  const app = express();
  const httpServer = http.createServer(app);

  app.set("trust proxy", 1);

  const allowedOrigins = getAllowedOrigins();

  console.log("[MY CONNECT] Allowed origins:", allowedOrigins);

  // CORS middleware
  app.use((req, res, next) => {
    const origin = req.headers.origin;

    res.setHeader("Vary", "Origin");

    if (origin) {
      const normalizedOrigin = normalizeOrigin(origin);

      if (!allowedOrigins.includes(normalizedOrigin)) {
        console.warn("[CORS] Blocked origin:", origin);

        if (req.method === "OPTIONS") {
          res.status(403).json({
            error: "Origin not allowed by CORS policy.",
          });
          return;
        }
      } else {
        res.setHeader("Access-Control-Allow-Origin", origin);
      }
    }

    res.setHeader(
      "Access-Control-Allow-Methods",
      "GET, POST, PUT, PATCH, DELETE, OPTIONS"
    );

    res.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type, Authorization, X-Requested-With"
    );

    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }

    next();
  });

  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ extended: true, limit: "2mb" }));

  app.use(sanitizeRequestMiddleware);

  // Health check
  app.get("/api/health", (_req, res) => {
    res.status(200).json({
      status: "ok",
      app: "MY CONNECT",
      timestamp: new Date().toISOString(),
    });
  });

  // API routes
  app.use("/api/auth", authRoutes);
  app.use("/api/branches", branchRoutes);
  app.use("/api/departments", departmentRoutes);
  app.use("/api/employees", employeeRoutes);
  app.use("/api/leads", leadRoutes);
  app.use("/api/calls", callRoutes);
  app.use("/api/followups", followUpRoutes);
  app.use("/api/analytics", analyticsRoutes);
  app.use("/api/notifications", notificationRoutes);
  app.use("/api/settings", settingsRoutes);

  // Unknown API endpoint
  app.use("/api", (_req, res) => {
    res.status(404).json({
      error: "API endpoint not found.",
    });
  });

  // Error handler
  app.use(
    (
      err: Error,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      console.error("[MY CONNECT API Error]", err);

      res.status(500).json({
        error: "An unexpected server error occurred.",
      });
    }
  );

  // Initialize Socket.IO
  initSocketServer(httpServer);

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log("--------------------------------------");
    console.log("[MY CONNECT] Backend started");
    console.log(`[MY CONNECT] Port: ${PORT}`);
    console.log("[MY CONNECT] Health: /api/health");
    console.log("[MY CONNECT] MongoDB:", store.isMongoConnected());
    console.log("--------------------------------------");
  });
}

startServer().catch((err) => {
  console.error("[MY CONNECT] Fatal startup error:", err);
  process.exit(1);
});