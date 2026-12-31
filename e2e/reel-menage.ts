import { rmSync } from "node:fs";

/** Jette la base de test. */
export default () => rmSync(process.env.QUETE_E2E_DONNEES!, { recursive: true, force: true });
