import {createMiddleware} from '@tanstack/react-start';
/** La session existante reste sur le domaine du site ; pas de client du panel dans le site. */
export const jetonVisite=createMiddleware({type:'function'}).client(async({next})=>{let jeton='';try{const session:unknown=JSON.parse(window.localStorage.getItem('panel-session')??'null');if(session&&typeof session==='object'){const valeur=(session as {access_token?:unknown}).access_token;if(typeof valeur==='string'&&valeur.length<8000)jeton=valeur;}}catch{}return next({headers:jeton?{Authorization:`Bearer ${jeton}`}:{}});});
