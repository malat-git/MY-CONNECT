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
const CLIENT_URL = process.env.CLIENT_URL || "http://localhost:5173";

async function startServer() {
  await store.init();

  const app = express();
  const httpServer = http.createServer(app);

  initSocketServer(httpServer);

  app.set("trust proxy", 1);

  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && (origin === CLIENT_URL || origin === "http://localhost:5173" || origin === "http://127.0.0.1:5173")) {
      res.setHeader("Access-Control-Allow-Origin", origin);
    }
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ extended: true, limit: "2mb" }));
  app.use(sanitizeRequestMiddleware);

  app.get("/api/health", (_req, res) => {
    res.json({
      status: "ok",
      app: "MY CONNECT",
      timestamp: new Date().toISOString(),
    });
  });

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

  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "API endpoint not found." });
  });

  app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error("[MY CONNECT API Error]", err.message);
    res.status(400).json({ error: err.message || "An unexpected server error occurred." });
  });

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`[MY CONNECT Backend] API & Socket.IO server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("[MY CONNECT Backend] Fatal startup error:", err);
  process.exit(1);
});
