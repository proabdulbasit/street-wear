import {Banderole} from './Banderole';
import {useSite} from './Site';

export function BanderoleSite(){
 const {site}=useSite();
 const b=site.banderole;if(!b||!b.texte.split('|').some(p=>p.trim()))return null;
 return <Banderole {...b}/>;
}