import {useLanguePanel} from "./langue-panel";
import {a as traduirePanel} from "./langue-panel";
import { useEffect, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/lib/backend-panel";
import { attenteApresEchecs } from "@/lib/produits";
import { LOGO_VERTICAL, NOM_PANEL } from "@/lib/marque";

const CLE_ESSAIS = "panel-essais";
// Le même message dans tous les cas : il ne dit pas si c'est l'e-mail ou le mot de passe.
export const MESSAGE_REFUS = "E-mail ou mot de passe incorrect.";

type Essais = { echecs: number; jusqu: number };

function lireEssais(): Essais {
  try {
    const brut: unknown = JSON.parse(localStorage.getItem(CLE_ESSAIS) ?? "{}");
    if (brut && typeof brut === "object" && "echecs" in brut && "jusqu" in brut) {
      const { echecs, jusqu } = brut as { echecs: unknown; jusqu: unknown };
      if (typeof echecs === "number" && typeof jusqu === "number") return { echecs, jusqu };
    }
  } catch {
    // Stockage illisible : on repart de zéro.
  }
  return { echecs: 0, jusqu: 0 };
}

export function noterEchec(): void {
  const echecs = lireEssais().echecs + 1;
  const jusqu = Date.now() + attenteApresEchecs(echecs) * 1000;
  try {
    localStorage.setItem(CLE_ESSAIS, JSON.stringify({ echecs, jusqu }));
  } catch {
    // Stockage bloqué : la limite du backend reste active.
  }
}

export function oublierEchecs(): void {
  try {
    localStorage.removeItem(CLE_ESSAIS);
  } catch {
    // Rien à faire.
  }
}

export function Connexion({ refus, onConnecte }: { refus: boolean; onConnecte: () => void }) {
useLanguePanel();

  const [email, setEmail] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState(refus ? MESSAGE_REFUS : "");
  const [attente, setAttente] = useState(0);

  useEffect(() => {
    const calculer = () =>
      setAttente(Math.max(0, Math.ceil((lireEssais().jusqu - Date.now()) / 1000)));
    calculer();
    const minuterie = window.setInterval(calculer, 1000);
    return () => window.clearInterval(minuterie);
  }, [erreur]);

  async function entrer(evenement: FormEvent) {
    evenement.preventDefault();
    if (envoi || attente > 0) return;
    setEnvoi(true);
    setErreur("");
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password: motDePasse,
    });
    setEnvoi(false);
    if (error) {
      noterEchec();
      setMotDePasse("");
      setErreur(MESSAGE_REFUS);
      return;
    }
    onConnecte();
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <form
        onSubmit={entrer}
        className="w-full max-w-sm rounded-3xl bg-card p-6 shadow-sm"
        noValidate
      >
        <h1 className="flex justify-center">
          <img
            src={LOGO_VERTICAL.src}
            alt={NOM_PANEL}
            width={LOGO_VERTICAL.width}
            height={LOGO_VERTICAL.height}
            className="size-40"
          />
        </h1>
        <div className="mt-6 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email" className="text-base">
              
              {traduirePanel("E-mail")}
            </Label>
            <Input
              id="email"
              type="email"
              autoComplete="username"
              inputMode="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-12 rounded-xl text-base md:text-base"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="mot-de-passe" className="text-base">
              
              {traduirePanel("Mot de passe")}
            </Label>
            <Input
              id="mot-de-passe"
              type="password"
              autoComplete="current-password"
              required
              value={motDePasse}
              onChange={(e) => setMotDePasse(e.target.value)}
              className="h-12 rounded-xl text-base md:text-base"
            />
          </div>
        </div>
        <p role="alert" aria-live="assertive" className="mt-4 min-h-6 text-base text-destructive">
          {attente > 0 ? traduirePanel(`Trop d'essais. Réessaie dans ${attente} s.`) : traduirePanel(erreur)}
        </p>
        <Button
          type="submit"
          disabled={envoi || attente > 0 || email.trim() === "" || motDePasse === ""}
          className="mt-2 min-h-12 h-auto w-full rounded-full text-base whitespace-normal break-words"
        >
          {envoi ? traduirePanel("Un instant…") : traduirePanel("Entrer")}
        </Button>
      </form>
    </main>
  );
}
