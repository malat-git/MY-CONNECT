import "dotenv/config";
import { store } from "../config/store";

async function runSeed() {
  await store.init();
  console.log("[MY CONNECT Seed] Database ready with demo branches, users, leads, calls, and follow-ups.");
  console.log("Demo Login Accounts (Password: Connect@2026):");
  console.log("  Super Admin  : superadmin@myconnect.io");
  console.log("  Branch Admin : branch.mumbai@myconnect.io");
  console.log("  Team Leader  : tl.mumbai@myconnect.io");
  console.log("  Employee     : ananya.sharma@myconnect.io");
  process.exit(0);
}

runSeed().catch((err) => {
  console.error("[MY CONNECT Seed] Error:", err);
  process.exit(1);
});
