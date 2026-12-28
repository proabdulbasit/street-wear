import {Title} from '@radix-ui/react-dialog';
import {cn} from '@/lib/utils';
/** Texte intégral et hauteur naturelle ; chaque écran garde sa police et sa taille. */
export function TitreProduit({nom,balise='h3',className}:{nom:string;balise?:'h2'|'h3'|'strong'|'span'|'dialogue';className?:string}){const Tag=balise==='dialogue'?Title:balise;return <Tag className={cn('titre-produit',className)} data-testid="titre-produit">{nom}</Tag>;}
