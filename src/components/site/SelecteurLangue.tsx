import {LANGUES} from '@/lib/catalogue';
import {useSite} from './Site';
export function SelecteurLangue(){const {site,t,langue,changerLangue}=useSite();if(!site.boutonLangue)return null;return <div className="langues" role="group" aria-label={t('entete.langue')}>{LANGUES.map(l=><button key={l} type="button" lang={l} aria-label={{fr:'Français',nl:'Nederlands',en:'English'}[l]} aria-pressed={l===langue} onClick={()=>changerLangue(l)}>{l.toUpperCase()}</button>)}</div>;}
