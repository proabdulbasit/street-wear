import {createServerFn} from '@tanstack/react-start';
import {jetonAdmin} from './admin-jeton';
import {compterVisites} from './visiteurs.server';
export const lireVisites=createServerFn({method:'GET'}).middleware([jetonAdmin]).handler(()=>compterVisites());
