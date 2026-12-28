import {beforeEach,afterEach,it,expect,vi} from 'vitest';
import {cleanup,render,screen,fireEvent,waitFor} from '@testing-library/react';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {createMemoryHistory,createRootRoute,createRoute,createRouter,Outlet,RouterProvider} from '@tanstack/react-router';
import {EditionReglages} from '@/components/admin/Reglages';
import {sauverTousReglages} from '@/components/admin/reglages-donnees';
import {reglageEssai} from './reglages-fixture';
vi.mock('@/components/admin/reglages-donnees',()=>({lireTousReglages:vi.fn(),sauverTousReglages:vi.fn()}));
vi.mock('@/lib/photos-envoi',()=>({envoyerPhotoProduit:vi.fn()}));
const qc=new QueryClient({defaultOptions:{queries:{retry:false}}});
beforeEach(()=>{vi.clearAllMocks();});afterEach(()=>{cleanup();qc.clear();});
async function ouvrir(){const root=createRootRoute({component:()=> <QueryClientProvider client={qc}><Outlet/></QueryClientProvider>});const admin=createRoute({getParentRoute:()=>root,path:'/admin',validateSearch:(s:Record<string,unknown>)=>({onglet:typeof s['onglet']==='string'?s['onglet']:'reglages',...(typeof s['q']==='string'?{q:s['q']}:{} )}),component:()=> <EditionReglages donnees={reglageEssai()}/>});const r=createRouter({routeTree:root.addChildren([admin]),history:createMemoryHistory({initialEntries:['/admin?onglet=reglages']})});await r.load();render(<RouterProvider router={r}/>);await screen.findByRole('heading',{name:'Réglages'});}
it('affiche dix rubriques, les valeurs actuelles et Enregistrer désactivé',async()=>{await ouvrir();expect(document.querySelectorAll('form > details')).toHaveLength(10);expect(screen.getByRole('button',{name:'Enregistrer'})).toBeDisabled();expect(screen.getByLabelText('Nom du site')).toHaveValue('Boutique test');});
it('enregistre uniquement le nom édité et conserve les autres réglages',async()=>{await ouvrir();vi.mocked(sauverTousReglages).mockResolvedValue({...reglageEssai(),apparence:{...reglageEssai().apparence,nom_site:'Nouveau nom'}});fireEvent.click(screen.getByText('Apparence'));fireEvent.change(screen.getByLabelText('Nom du site'),{target:{value:'Nouveau nom'}});fireEvent.click(screen.getByRole('button',{name:'Enregistrer'}));await waitFor(()=>expect(sauverTousReglages).toHaveBeenCalledWith([{table:'apparence',id:'true',action:'modifier',modifs:{nom_site:'Nouveau nom'},attendu:{nom_site:'Boutique test'}}]));await waitFor(()=>expect(screen.getByRole('button',{name:'Enregistrer'})).toBeDisabled());});
it('affiche les rubriques en néerlandais sans modifier les données',async()=>{await ouvrir();fireEvent.click(screen.getByRole('button',{name:/^NL$/}));expect(screen.getByRole('heading',{name:'Instellingen'})).toBeVisible();expect(screen.getByRole('button',{name:'Opslaan'})).toBeDisabled();expect(screen.getByText('Categorieën, maten en merken')).toBeVisible();});
