// Lance le serveur (port 3000) et Vite ensemble ; l'arrêt de l'un arrête l'autre.
import { spawn } from "node:child_process";

const enfants = [["tsx", "watch", "server/index.ts"], ["vite"]].map(([cmd, ...args]) => spawn(cmd, args, { stdio: "inherit", env: { ...process.env, NODE_ENV: cmd === "tsx" ? "development" : process.env.NODE_ENV } }));
const arreter = () => enfants.forEach((e) => e.kill("SIGTERM"));
for (const e of enfants) e.on("exit", (code) => { process.exitCode ??= code ?? 0; arreter(); });
process.on("SIGINT", arreter);
process.on("SIGTERM", arreter);
