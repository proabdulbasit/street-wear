import {useLanguePanel} from "./langue-panel";
import {a as traduirePanel} from "./langue-panel";
import {LanguePanel,LanguesPanel} from "./langue-panel";
import {PersonnesEnLigne} from "./PersonnesEnLigne";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, getRouteApi } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ClipboardList, ExternalLink, Home, Package, Settings, User } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { AccueilPanel } from "@/components/admin/Accueil";
import { Commandes } from "@/components/admin/Commandes";
import { Connexion, noterEchec, oublierEchecs } from "@/components/admin/Connexion";
import { chargerNumeroWhatsapp, compterCommandesAValider } from "@/components/admin/donnees";
import { FicheCommande } from "@/components/admin/FicheCommande";
import { FicheProduit } from "@/components/admin/FicheProduit";
import { Produits } from "@/components/admin/Produits";
import { Profil } from "@/components/admin/Profil";
import { CLE_NUMERO, MESSAGE_SANS_NUMERO, Reglages } from "@/components/admin/Reglages";
import { Toaster } from "@/components/ui/sonner";
import { supabase } from "@/lib/backend-panel";
import { verifierAdmin } from "@/lib/admin.functions";
import { LOGO_SITE, NOM_PANEL } from "@/lib/marque";

const route = getRouteApi("/admin");

const ONGLETS = [
  { cle: "commandes", nom: "Commandes", Icone: ClipboardList },
  { cle: "produits", nom: "Produits", Icone: Package },
  { cle: "accueil", nom: "Accueil", Icone: Home },
  { cle: "reglages", nom: "Réglages", Icone: Settings },
] as const;

type Etat =
  | { phase: "verification" }
  | { phase: "connexion"; refus: boolean }
  | { phase: "erreur" }
  | { phase: "admin"; email: string };

export default function Panel(){
useLanguePanel();
return <LanguePanel><PanelInterne/></LanguePanel>;}

function PanelInterne() {
useLanguePanel();

  const [etat, setEtat] = useState<Etat>({ phase: "verification" });
  const queryClient = useQueryClient();
  const demanderVerification = useServerFn(verifierAdmin);

  // Le serveur contrôle le jeton et la table des admins. Sans son accord, rien n'est affiché ni chargé.
  const verifier = useCallback(
    async (apresSaisie: boolean) => {
      const { data } = await supabase.auth.getSession();
      const session = data.session;
      if (!session) {
        setEtat({ phase: "connexion", refus: false });
        return;
      }
      let admin = false;
      try {
        admin = (await demanderVerification()).admin;
      } catch {
        // Coupure : la session reste intacte, rien n'est affiché tant que le serveur n'a pas répondu.
        setEtat({ phase: "erreur" });
        return;
      }
      if (!admin) {
        if (apresSaisie) noterEchec();
        queryClient.clear();
        await supabase.auth.signOut();
        setEtat({ phase: "connexion", refus: apresSaisie });
        return;
      }
      oublierEchecs();
      setEtat({ phase: "admin", email: session.user.email ?? "" });
    },
    [demanderVerification, queryClient],
  );

  useEffect(() => {
    void verifier(false);
    const { data } = supabase.auth.onAuthStateChange((evenement) => {
      if (evenement === "SIGNED_OUT") {
        queryClient.clear();
        setEtat({ phase: "connexion", refus: false });
      }
    });
    return () => data.subscription.unsubscribe();
  }, [verifier, queryClient]);

  async function deconnecter() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    setEtat({ phase: "connexion", refus: false });
  }

  if (etat.phase === "verification") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background" role="status">
        <div className="fixed right-3 top-3"><LanguesPanel/></div><span className="text-base text-muted-foreground">{traduirePanel("Chargement…")}</span>
      </div>
    );
  }
  if (etat.phase === "erreur") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-6 text-center" role="alert">
        <div className="fixed right-3 top-3"><LanguesPanel/></div>
        <p className="text-base text-muted-foreground">{traduirePanel("Connexion au serveur impossible.")}</p>
        <button
          type="button"
          onClick={() => {
            setEtat({ phase: "verification" });
            void verifier(false);
          }}
          className="inline-flex h-12 items-center rounded-full bg-primary px-6 text-base font-semibold text-primary-foreground"
        >
          {traduirePanel("Réessayer")}
        </button>
      </div>
    );
  }
  if (etat.phase === "connexion") {
    return (
      <><div className="fixed right-3 top-3 z-50"><LanguesPanel/></div><Connexion
        key={etat.refus ? "refus" : "normal"}
        refus={etat.refus}
        onConnecte={() => {
          setEtat({ phase: "verification" });
          void verifier(true);
        }}
      /></>
    );
  }
  return <Interieur email={etat.email} onDeconnexion={deconnecter} />;
}

function Interieur({ email, onDeconnexion }: { email: string; onDeconnexion: () => void }) {
useLanguePanel();

  const recherche = route.useSearch();
  const onglet = recherche.onglet ?? "commandes";
  const [profilOuvert, setProfilOuvert] = useState(false);
  const { data: aValider = 0 } = useQuery({
    queryKey: ["admin", "commandes-a-valider"],
    queryFn: compterCommandesAValider,
    refetchInterval: 20_000,
  });
  const queryClient = useQueryClient();

  // Une nouvelle commande ou un changement de statut : les listes se relisent seules, sans recharger.
  // Le signal ne sert qu'à relire ; si la liaison en direct tombe, la relecture toutes les 20 s prend le relais.
  useEffect(() => {
    const relire = () => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "commandes"] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "commandes-a-valider"] });
    };
    const canal = supabase
      .channel(`commandes-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "commandes" }, relire)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "commandes" }, relire)
      .subscribe();
    return () => {
      void supabase.removeChannel(canal);
    };
  }, [queryClient]);
  const { data: numero } = useQuery({ queryKey: CLE_NUMERO, queryFn: chargerNumeroWhatsapp });
  const enFiche =
    (onglet === "commandes" && recherche.commande !== undefined) ||
    (onglet === "produits" && recherche.produit !== undefined) ||
    (onglet === "accueil" && (recherche.pack !== undefined || recherche.bulle !== undefined));

  return (
    <div className="min-h-screen bg-background text-base">
      <header className="sticky top-0 z-30 border-b border-border bg-background/95">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between gap-2 px-3 min-[360px]:px-4">
          <img
            src={LOGO_SITE.src}
            alt={NOM_PANEL}
            width={LOGO_SITE.width}
            height={LOGO_SITE.height}
            className="h-11 w-auto min-w-0 shrink object-contain"
          />
          <div className="flex items-center gap-2">
            <a
              href="/"
              target="_blank"
              rel="noopener"
              className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full border border-border bg-card px-3 text-sm font-medium min-[360px]:px-4"
            >
              
              {traduirePanel("Voir le site")}
              <ExternalLink className="size-4" aria-hidden="true" />
            </a>
            <button
              type="button"
              aria-label={traduirePanel("Profil")}
              onClick={() => setProfilOuvert(true)}
              className="inline-flex size-11 items-center justify-center rounded-full bg-primary text-primary-foreground"
            >
              <User className="size-5" aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-3 pb-2 min-[360px]:px-4"><PersonnesEnLigne/><LanguesPanel/></div>
      </header>

      <main className={`mx-auto max-w-3xl px-4 pt-4 ${enFiche ? "pb-32" : "pb-28"}`}>
        {onglet === "produits" ? (
          recherche.produit !== undefined ? (
            <FicheProduit key={recherche.produit} identifiant={recherche.produit} />
          ) : (
            <Produits />
          )
        ) : onglet === "accueil" ? (
          <AccueilPanel />
        ) : onglet === "reglages" ? (
          <Reglages surProfil={()=>setProfilOuvert(true)} />
        ) : (
          <div className="space-y-3">
            {numero === "" && (
              <Link
                to="/admin"
                search={{ onglet: "reglages" }}
                className="block rounded-2xl bg-accent p-4 text-base font-semibold text-accent-foreground underline underline-offset-4"
              >
                {traduirePanel(MESSAGE_SANS_NUMERO)}
              </Link>
            )}
            {recherche.commande !== undefined ? (
              <FicheCommande key={recherche.commande} id={recherche.commande} />
            ) : (
              <Commandes />
            )}
          </div>
        )}
      </main>

      {!enFiche && (
        <nav
          aria-label={traduirePanel("Onglets du panel")}
          className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card pb-[env(safe-area-inset-bottom)]"
        >
          <ul className="mx-auto grid max-w-3xl grid-cols-4">
            {ONGLETS.map(({ cle, nom, Icone }) => {
              const actif = onglet === cle;
              return (
                <li key={cle}>
                  <Link
                    to="/admin"
                    search={{ onglet: cle }}
                    aria-current={actif ? "page" : undefined}
                    className={`relative flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium ${actif ? "text-foreground" : "text-muted-foreground"}`}
                  >
                    <span
                      className={`relative flex h-7 w-12 items-center justify-center rounded-full ${actif ? "bg-accent" : ""}`}
                    >
                      <Icone className="size-5" aria-hidden="true" />
                      {cle === "commandes" && aValider > 0 && (
                        <span className="absolute -right-2 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full border border-foreground bg-accent px-1 text-[11px] font-bold text-accent-foreground">
                          {aValider > 99 ? "99+" : aValider}
                          <span className="sr-only">  {traduirePanel("commandes à valider")}</span>
                        </span>
                      )}
                    </span>
                    {traduirePanel(nom)}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}

      <Profil
        ouvert={profilOuvert}
        onFermer={() => setProfilOuvert(false)}
        email={email}
        onDeconnexion={onDeconnexion}
      />
      <Toaster position="top-center" />
    </div>
  );
}
