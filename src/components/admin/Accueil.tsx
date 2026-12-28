import {nomCategorie} from "./langue-panel";
import {prixPanel} from "./langue-panel";
import {EditeurBarres} from "./EditeurBarres";
import {useLanguePanel} from "./langue-panel";
import {a as traduirePanel} from "./langue-panel";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, useRef } from "react";
import { useServerFn } from "@tanstack/react-start";
import { requeteAccueil } from "@/lib/catalogue-requetes";
import { enregistrerToutAccueil } from "@/lib/accueil-admin.functions";
import { EditeurAccueil } from "@/components/admin/EditeurAccueil";
import { getRouteApi, useBlocker, useRouter } from "@tanstack/react-router";
import { ArrowDown, ArrowUp, ChevronRight, Plus } from "lucide-react";
import { toast } from "sonner";

import {
  basculerBulle,
  basculerPack,
  chargerAccueilAdmin,
  ordonnerBulles,
  type AccueilAdmin,
  type BulleAdmin,
} from "@/components/admin/donnees-accueil";
import { FicheBulle } from "@/components/admin/FicheBulle";
import { FichePack } from "@/components/admin/FichePack";
import { Switch } from "@/components/ui/switch";
import { COULEURS_BULLE, MAX_BULLES_CATEGORIES, couleurValide, packEnCours } from "@/lib/accueil";


const route = getRouteApi("/admin");
export const CLE_ACCUEIL = ["admin", "accueil"] as const;
const PLACES_ACCUEIL = ["Grande à gauche", "En haut à droite", "En bas à droite"];

function message(erreur: unknown): string {
  return traduirePanel(erreur instanceof Error ? erreur.message : "Une erreur est survenue.");
}

export function AccueilPanel() {
useLanguePanel();

  const recherche = route.useSearch();
  const navigate=route.useNavigate();const queryClient=useQueryClient();const router=useRouter();
  const [ecran,voirEcran]=useState<'flottantes'|'pack'|null>(recherche.bulle?'flottantes':null);
  const [modifie,setModifie]=useState(false);const quitter=useRef(false);
  const enregistrer=useServerFn(enregistrerToutAccueil);
  const sauvegarde=useMutation({mutationFn:enregistrer});
  useBlocker({shouldBlockFn:()=>!quitter.current&&modifie&&!window.confirm(traduirePanel("Quitter sans enregistrer tes changements ?")),enableBeforeUnload:()=>modifie});
  const accueil = useQuery({ queryKey: CLE_ACCUEIL, queryFn: chargerAccueilAdmin });

  if (accueil.isPending) {
    return (
      <p className="text-muted-foreground" role="status">
        
        {traduirePanel("Chargement…")}
      </p>
    );
  }
  if (accueil.isError) {
    return (
      <p className="text-destructive" role="alert">
        {message(accueil.error)}
      </p>
    );
  }
  if (recherche.pack !== undefined) {
    return <FichePack key={recherche.pack} identifiant={recherche.pack} donnees={accueil.data} />;
  }
  if(ecran==='pack')return <EditeurBarres donnees={accueil.data} onModifie={setModifie} onQuitter={()=>{setModifie(false);voirEcran(null);}} onEnregistre={async()=>{const frais=await chargerAccueilAdmin();queryClient.setQueryData(CLE_ACCUEIL,frais);await queryClient.invalidateQueries({queryKey:["accueil"]});}}/>;
  if(ecran===null)return <section aria-labelledby="accueil-choix"><h1 id="accueil-choix" className="font-display text-2xl">{traduirePanel("Accueil")}</h1><div className="mt-4 grid gap-3 md:grid-cols-2">{([['flottantes','Bulles flottantes',"Sur la page d’accueil"],['pack','Bulles du pack','Dans le panier']] as const).map(([id,titre,description])=><button type="button" key={id} onClick={()=>{quitter.current=false;voirEcran(id);}} className="min-h-[72px] rounded-3xl border border-border bg-card p-4 text-left whitespace-normal break-words"><strong className="block text-lg">{traduirePanel(titre)}</strong><span className="block text-sm text-muted-foreground">{traduirePanel(description)}</span></button>)}</div></section>;
  return <EditeurAccueil donnees={accueil.data} {...(recherche.bulle ? {initiale:recherche.bulle} : {})} onModifie={setModifie} onQuitter={()=>{setModifie(false);voirEcran(null);if(recherche.bulle)void navigate({to:'.',search:prev=>{const {bulle,...reste}=prev;return reste;}});}} onEnregistrer={async(data)=>{await sauvegarde.mutateAsync({data});const frais=await chargerAccueilAdmin();queryClient.setQueryData(CLE_ACCUEIL,frais);await queryClient.fetchQuery({...requeteAccueil,staleTime:0});await router.invalidate();return frais;}}/>;
}

function Pastille({ couleur }: { couleur: string }) {
useLanguePanel();

  const [, fond, vive] = COULEURS_BULLE[couleurValide(couleur)];
  return (
    <span
      aria-hidden="true"
      className="size-9 shrink-0 rounded-full border-4"
      style={{ backgroundColor: vive, borderColor: fond }}
    />
  );
}

function Listes({ donnees }: { donnees: AccueilAdmin }) {
useLanguePanel();

  const navigate = route.useNavigate();
  const queryClient = useQueryClient();
  const rafraichir = () => queryClient.invalidateQueries({ queryKey: CLE_ACCUEIL });
  const maintenant = Date.now();

  const promos = donnees.bulles.filter((b) => b.type === "promo");
  const categoriesActives = donnees.categories.filter((c) => c.actif);
  const bullesCategories = donnees.bulles.filter(
    (b) => b.type === "categorie" && categoriesActives.some((c) => c.id === b.categorie_id),
  );
  const sansBulle = categoriesActives.filter((c) => !bullesCategories.some((b) => b.categorie_id === c.id));

  const bascule = useMutation({
    mutationFn: (v: { genre: "pack" | "bulle"; id: string; actif: boolean }) =>
      v.genre === "pack" ? basculerPack(v.id, v.actif) : basculerBulle(v.id, v.actif),
    onSuccess: rafraichir,
    onError: (e) => toast.error(message(e)),
  });
  const ordre = useMutation({
    mutationFn: ordonnerBulles,
    onSuccess: rafraichir,
    onError: (e) => toast.error(message(e)),
  });

  function deplacer(liste: BulleAdmin[], rang: number, sens: -1 | 1) {
    const cible = rang + sens;
    if (cible < 0 || cible >= liste.length) return;
    const identifiants = liste.map((b) => b.id);
    const [id] = identifiants.splice(rang, 1);
    if (!id) return;
    identifiants.splice(cible, 0, id);
    ordre.mutate(identifiants);
  }

  function etatPromo(bulle: BulleAdmin): string {
    if (!bulle.pack_id) return bulle.actif ? traduirePanel("Affichée") : traduirePanel("Coupée");
    const pack = donnees.packs.find((p) => p.id === bulle.pack_id);
    if (!pack) return traduirePanel("Coupée");
    if (!bulle.actif) return traduirePanel(`Coupée · ${pack.nom}`);
    if (!packEnCours(pack, maintenant)) return traduirePanel(`Cachée : le pack ${pack.nom} est coupé ou hors dates`);
    if (!pack.afficher_bulle) return traduirePanel(`Cachée : le pack ${pack.nom} n'est pas affiché en bulle`);
    return traduirePanel(`Affichée · ${pack.nom}`);
  }

  let rangActif = 0;
  const ligne = "flex min-h-16 items-center gap-3 rounded-2xl border border-border p-2 pl-3";
  // Sur téléphone, le titre garde toute la première ligne ; les flèches et l'interrupteur passent dessous.
  const ligneBulle =
    "flex flex-wrap items-center justify-end gap-x-3 gap-y-1 rounded-2xl border border-border p-2 pl-3";
  const bouton =
    "inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-border disabled:opacity-40";
  const ajouter =
    "mt-3 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full border border-dashed border-foreground text-base font-medium";

  return (
    <div className="space-y-3">
      <h1 className="font-display text-2xl">{traduirePanel("Accueil")}</h1>

      <section className="rounded-3xl bg-card p-4" aria-labelledby="titre-packs">
        <h2 id="titre-packs" className="font-semibold">
          
          {traduirePanel("Packs")}
        </h2>
        <p className="text-sm text-muted-foreground">{traduirePanel("Couper un pack cache aussi sa bulle.")}</p>
        <ul className="mt-3 space-y-2" aria-label={traduirePanel("Packs")}>
          {donnees.packs.map((pack) => (
            <li key={pack.id} className={ligne}>
              <button
                type="button"
                onClick={() => void navigate({ to: ".", search: (prev) => ({ ...prev, pack: pack.id }) })}
                className="flex min-h-11 h-auto min-w-0 flex-1 items-center gap-2 text-left whitespace-normal break-words"
                aria-label={traduirePanel(`Modifier le pack ${pack.nom}`)}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{pack.nom}</span>
                  <span className="block truncate text-sm text-muted-foreground">
                    {prixPanel(pack.prix_centimes)} ·{" "}
                    {!pack.actif ? traduirePanel("Coupé") : packEnCours(pack, maintenant) ? traduirePanel("Actif") : traduirePanel("Hors dates")}
                  </span>
                </span>
                <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
              </button>
              <Switch
                checked={pack.actif}
                onCheckedChange={(actif) => bascule.mutate({ genre: "pack", id: pack.id, actif })}
                aria-label={traduirePanel(`Pack ${pack.nom} actif`)}
              />
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={() => void navigate({ to: ".", search: (prev) => ({ ...prev, pack: "nouveau" }) })}
          className={ajouter}
        >
          <Plus className="size-5" aria-hidden="true" />
          
          {traduirePanel("Nouveau pack")}
        </button>
      </section>

      <section className="rounded-3xl bg-card p-4" aria-labelledby="titre-promos">
        <h2 id="titre-promos" className="font-semibold">
          
          {traduirePanel("Bulles promo")}
        </h2>
        <p className="text-sm text-muted-foreground">
          
          {traduirePanel("En haut de l'accueil et du catalogue. Avec plusieurs promos actives, elles défilent dans cet ordre.")}
        </p>
        <ul className="mt-3 space-y-2" aria-label={traduirePanel("Bulles promo")}>
          {promos.map((bulle, rang) => (
            <li key={bulle.id} className={ligneBulle}>
              <Pastille couleur={bulle.couleur} />
              <button
                type="button"
                onClick={() => void navigate({ to: ".", search: (prev) => ({ ...prev, bulle: bulle.id }) })}
                className="min-h-11 min-w-0 flex-1 basis-[calc(100%-3.25rem)] text-left sm:basis-0"
                aria-label={traduirePanel(`Modifier la promo ${bulle.titre}`)}
              >
                <span className="block truncate font-semibold">{bulle.titre}</span>
                <span className="block truncate text-sm text-muted-foreground">{etatPromo(bulle)}</span>
              </button>
              <button
                type="button"
                disabled={rang === 0 || ordre.isPending}
                onClick={() => deplacer(promos, rang, -1)}
                aria-label={traduirePanel(`Monter la promo ${bulle.titre}`)}
                className={bouton}
              >
                <ArrowUp className="size-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                disabled={rang === promos.length - 1 || ordre.isPending}
                onClick={() => deplacer(promos, rang, 1)}
                aria-label={traduirePanel(`Descendre la promo ${bulle.titre}`)}
                className={bouton}
              >
                <ArrowDown className="size-4" aria-hidden="true" />
              </button>
              <Switch
                checked={bulle.actif}
                onCheckedChange={(actif) => bascule.mutate({ genre: "bulle", id: bulle.id, actif })}
                aria-label={traduirePanel(`Promo ${bulle.titre} active`)}
              />
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={() => void navigate({ to: ".", search: (prev) => ({ ...prev, bulle: "nouvelle" }) })}
          className={ajouter}
        >
          <Plus className="size-5" aria-hidden="true" />
          
          {traduirePanel("Nouvelle promo")}
        </button>
      </section>

      <section className="rounded-3xl bg-card p-4" aria-labelledby="titre-bulles-categories">
        <h2 id="titre-bulles-categories" className="font-semibold">
          
          {traduirePanel("Bulles de catégories")}
        </h2>
        <p className="text-sm text-muted-foreground">
          
          {traduirePanel("L'accueil montre les")} {MAX_BULLES_CATEGORIES}  {traduirePanel("premières bulles actives. Les autres catégories restent dans la barre du catalogue.")}
        </p>
        <ul className="mt-3 space-y-2" aria-label={traduirePanel("Bulles de catégories")}>
          {bullesCategories.map((bulle, rang) => {
            const place = bulle.actif ? rangActif++ : -1;
            return (
              <li key={bulle.id} className={ligneBulle}>
                <Pastille couleur={bulle.couleur} />
                <button
                  type="button"
                  onClick={() => void navigate({ to: ".", search: (prev) => ({ ...prev, bulle: bulle.id }) })}
                  className="min-h-11 h-auto min-w-0 flex-1 basis-[calc(100%-3.25rem)] text-left sm:basis-0 whitespace-normal break-words"
                  aria-label={traduirePanel(`Modifier la bulle ${bulle.titre}`)}
                >
                  <span className="block truncate font-semibold">{bulle.titre}</span>
                  <span className="block truncate text-sm text-muted-foreground">
                    {place < 0
                      ? traduirePanel("Coupée")
                      : (PLACES_ACCUEIL[place] ?? traduirePanel(`Non affichée (${MAX_BULLES_CATEGORIES} au maximum)`))}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={rang === 0 || ordre.isPending}
                  onClick={() => deplacer(bullesCategories, rang, -1)}
                  aria-label={traduirePanel(`Monter la bulle ${bulle.titre}`)}
                  className={bouton}
                >
                  <ArrowUp className="size-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  disabled={rang === bullesCategories.length - 1 || ordre.isPending}
                  onClick={() => deplacer(bullesCategories, rang, 1)}
                  aria-label={traduirePanel(`Descendre la bulle ${bulle.titre}`)}
                  className={bouton}
                >
                  <ArrowDown className="size-4" aria-hidden="true" />
                </button>
                <Switch
                  checked={bulle.actif}
                  onCheckedChange={(actif) => bascule.mutate({ genre: "bulle", id: bulle.id, actif })}
                  aria-label={traduirePanel(`Bulle ${bulle.titre} active`)}
                />
              </li>
            );
          })}
        </ul>
        {sansBulle.map((categorie) => (
          <button
            key={categorie.id}
            type="button"
            onClick={() =>
              void navigate({ to: ".", search: (prev) => ({ ...prev, bulle: "nouvelle", cat: categorie.id }) })
            }
            className={ajouter}
          >
            <Plus className="size-5" aria-hidden="true" />
            
            {traduirePanel("Créer la bulle")} {nomCategorie(categorie)}
          </button>
        ))}
      </section>
    </div>
  );
}
