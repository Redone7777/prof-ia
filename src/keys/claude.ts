/** État de Claude Code envoyé par le serveur (GET /api/claude). */
export interface ClaudeInfo {
  status: "connected" | "absent" | "paused" | "off";
  plan?: string;
  retryAt?: number;
}

const time = (t: number) => new Date(t).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
const planName = (p: string) => p.charAt(0).toUpperCase() + p.slice(1);

/** Ce que montre la ligne Claude du menu Clés API. */
export function describeClaude(info: ClaudeInfo): { label: string; tone: "ok" | "warn" | "off"; detail: string } {
  switch (info.status) {
    case "connected":
      return { label: "Connecté", tone: "ok", detail: info.plan ? `Abonnement ${planName(info.plan)}` : "Prépare les leçons" };
    case "paused":
      return { label: "En pause", tone: "warn", detail: `Gemini prend le relais${info.retryAt ? ` · réessai à ${time(info.retryAt)}` : ""}` };
    case "absent":
      return { label: "Non connecté", tone: "off", detail: "Installe Claude Code et lance claude une fois" };
    case "off":
      return { label: "Désactivé", tone: "off", detail: "PROF_IA_CLAUDE=off au lancement" };
  }
}
