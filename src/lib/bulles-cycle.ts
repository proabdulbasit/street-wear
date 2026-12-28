/** Les durées de la maquette ; une seule phase décide du masquage de tout le texte. */
export function phaseBulle(temps:number,promo:boolean):"arrivee"|"affiche"|"depart"|"cache" {
 if(temps<0)return "arrivee";const t=temps%(promo?7000:9000);
 if(promo)return t<630?"arrivee":t<4760?"affiche":t<6500?"depart":"cache";
 return t<630?"depart":t<1260?"cache":t<1980?"arrivee":"affiche";
}
