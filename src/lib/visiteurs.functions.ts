import {createServerFn} from '@tanstack/react-start';
import {jetonVisite} from './visite-jeton';
import {signalVisite} from './visiteurs';
import {enregistrerSignal} from './visiteurs.server';
export const signalerVisite=createServerFn({method:'POST'}).middleware([jetonVisite]).inputValidator(d=>signalVisite.parse(d)).handler(({data})=>enregistrerSignal(data));
