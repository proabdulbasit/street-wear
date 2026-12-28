const FORMAT = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Brussels",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

type Parties = { annee: number; mois: number; jour: number; heure: number; minute: number };

function parties(date: Date): Parties {
  const valeurs: Record<string, number> = {};
  for (const part of FORMAT.formatToParts(date)) {
    if (part.type !== "literal") valeurs[part.type] = Number(part.value);
  }
  return { annee: valeurs["year"]!, mois: valeurs["month"]!, jour: valeurs["day"]!, heure: valeurs["hour"] === 24 ? 0 : valeurs["hour"]!, minute: valeurs["minute"]! };
}

/** Valeur ISO de la base → valeur d'un champ datetime-local, toujours à Bruxelles. */
export function dateBruxellesLocale(valeur: unknown): string {
  if (!valeur) return "";
  const date = new Date(String(valeur));
  if (!Number.isFinite(date.getTime())) return "";
  const p = parties(date);
  return `${p.annee}-${String(p.mois).padStart(2, "0")}-${String(p.jour).padStart(2, "0")}T${String(p.heure).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}`;
}

/** Valeur du champ → ISO UTC, sans utiliser le fuseau de l'appareil. */
export function dateBruxellesIso(local: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local);
  if (!m) return null;
  const voulue = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
  let essai = voulue;
  for (let n = 0; n < 4; n++) {
    const p = parties(new Date(essai));
    const reel = Date.UTC(p.annee, p.mois - 1, p.jour, p.heure, p.minute);
    const ecart = reel - voulue;
    if (ecart === 0) return new Date(essai).toISOString();
    essai -= ecart;
  }
  return null;
}
