import { execSync } from "node:child_process";

const isVercelProduction = process.env.VERCEL_ENV === "production";

if (isVercelProduction) {
  console.log("[build] Vercel production detected — pushing Prisma schema...");
  execSync("npx prisma db push --skip-generate", { stdio: "inherit" });
} else {
  console.log(
    `[build] Skipping prisma db push (VERCEL_ENV=${process.env.VERCEL_ENV ?? "local"})`
  );
}

execSync("npx next build", { stdio: "inherit" });
