import {useLanguePanel} from "./langue-panel";
import {a as traduirePanel} from "./langue-panel";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/lib/backend-panel";

export function Profil({
  ouvert,
  onFermer,
  email,
  onDeconnexion,
}: {
  ouvert: boolean;
  onFermer: () => void;
  email: string;
  onDeconnexion: () => void;
}) {
useLanguePanel();

  const [ancien, setAncien] = useState("");
  const [nouveau, setNouveau] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState("");

  async function changer(evenement: FormEvent) {
    evenement.preventDefault();
    setErreur("");
    if (nouveau.length < 10)
      return setErreur(traduirePanel("Le nouveau mot de passe doit faire au moins 10 caractères."));
    if (nouveau !== confirmation)
      return setErreur(traduirePanel("Les deux nouveaux mots de passe sont différents."));
    if (nouveau === ancien)
      return setErreur(traduirePanel("Le nouveau mot de passe doit être différent de l'ancien."));
    setEnvoi(true);
    // L'ancien mot de passe est vérifié par le backend avant tout changement.
    const verification = await supabase.auth.signInWithPassword({ email, password: ancien });
    if (verification.error) {
      setEnvoi(false);
      return setErreur(traduirePanel("L'ancien mot de passe est incorrect."));
    }
    const { error } = await supabase.auth.updateUser({ password: nouveau });
    setEnvoi(false);
    if (error) return setErreur(traduirePanel("Le mot de passe n'a pas pu être changé. Essaie avec un autre."));
    setAncien("");
    setNouveau("");
    setConfirmation("");
    toast.success(traduirePanel("Mot de passe changé."));
    onFermer();
  }

  const champ = "h-12 rounded-xl text-base md:text-base";

  return (
    <Dialog open={ouvert} onOpenChange={(etat) => !etat && onFermer()}>
      <DialogContent className="max-h-[90svh] w-[calc(100vw-2rem)] max-w-md overflow-y-auto rounded-3xl">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">{traduirePanel("Profil")}</DialogTitle>
          <DialogDescription className="break-all text-base">{email}</DialogDescription>
        </DialogHeader>
        <form onSubmit={changer} className="space-y-4" noValidate>
          <h2 className="text-base font-semibold">{traduirePanel("Changer le mot de passe")}</h2>
          <div className="space-y-2">
            <Label htmlFor="ancien" className="text-base">
              
              {traduirePanel("Ancien mot de passe")}
            </Label>
            <Input
              id="ancien"
              type="password"
              autoComplete="current-password"
              value={ancien}
              onChange={(e) => setAncien(e.target.value)}
              className={champ}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="nouveau" className="text-base">
              
              {traduirePanel("Nouveau mot de passe")}
            </Label>
            <Input
              id="nouveau"
              type="password"
              autoComplete="new-password"
              value={nouveau}
              onChange={(e) => setNouveau(e.target.value)}
              className={champ}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="confirmation" className="text-base">
              
              {traduirePanel("Répète le nouveau mot de passe")}
            </Label>
            <Input
              id="confirmation"
              type="password"
              autoComplete="new-password"
              value={confirmation}
              onChange={(e) => setConfirmation(e.target.value)}
              className={champ}
            />
          </div>
          <p role="alert" className="min-h-6 text-base text-destructive">
            {traduirePanel((erreur)??"")}
          </p>
          <Button
            type="submit"
            disabled={envoi || ancien === "" || nouveau === ""}
            className="min-h-12 h-auto w-full rounded-full text-base whitespace-normal break-words"
          >
            {envoi ? traduirePanel("Un instant…") : traduirePanel("Changer le mot de passe")}
          </Button>
        </form>
        <Button
          variant="outline"
          onClick={onDeconnexion}
          className="min-h-12 h-auto w-full rounded-full bg-card text-base whitespace-normal break-words"
        >
          
          {traduirePanel("Se déconnecter")}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
