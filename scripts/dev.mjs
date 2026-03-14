import { execSync } from "node:child_process";

const args = process.argv.slice(2);
const urlArgIndex = args.findIndex((arg) => arg.startsWith("--url="));
const env = { ...process.env };

if (urlArgIndex !== -1) {
  const url = args[urlArgIndex].split("=").slice(1).join("=");
  args.splice(urlArgIndex, 1);
  env.WXT_START_URL = url;
}

const wxtArgs = args.join(" ");

execSync(`wxt ${wxtArgs}`, { stdio: "inherit", env });
