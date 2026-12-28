import {it,expect,vi,afterEach,beforeEach} from 'vitest';
import {render,screen,fireEvent,cleanup,act} from '@testing-library/react';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {createMemoryHistory,createRootRoute,createRoute,createRouter,Outlet,RouterProvider} from '@tanstack/react-router';
import {PersonnesEnLigne} from '@/components/admin/PersonnesEnLigne';
import {lireVisites} from '@/lib/visiteurs-admin.functions';
vi.mock('@/lib/visiteurs-admin.functions',()=>({lireVisites:vi.fn()}));
let qc:QueryClient;
beforeEach(()=>{vi.clearAllMocks();Object.defineProperty(document,'visibilityState',{configurable:true,value:'visible'});Object.defineProperty(navigator,'onLine',{configurable:true,value:true});qc=new QueryClient({defaultOptions:{queries:{retry:false}}});});
afterEach(()=>{cleanup();qc.clear();});
async function ouvrir(){const root=createRootRoute({component:()=> <QueryClientProvider client={qc}><Outlet/></QueryClientProvider>});const admin=createRoute({getParentRoute:()=>root,path:'/admin',component:PersonnesEnLigne});const r=createRouter({routeTree:root.addChildren([admin]),history:createMemoryHistory({initialEntries:['/admin']})});await r.load();render(<RouterProvider router={r}/>);}
it('affiche le total et le détail par page et panier',async()=>{vi.mocked(lireVisites).mockResolvedValue({total:2,paniers:1,pages:[{page:'fiche',reference:'CH-001',nom:'Basket test',nombre:1},{page:'panier',reference:null,nom:null,nombre:1}]});await ouvrir();const b=await screen.findByRole('button',{name:'2 en ligne'});fireEvent.click(b);expect(await screen.findByText('Fiche produit · Basket test')).toBeVisible();expect(screen.getByText('1 avec un panier non vide')).toBeVisible();});
it('n’affiche pas un ancien chiffre quand la connexion est coupée',async()=>{vi.mocked(lireVisites).mockResolvedValue({total:2,paniers:0,pages:[]});await ouvrir();await screen.findByRole('button',{name:'2 en ligne'});Object.defineProperty(navigator,'onLine',{configurable:true,value:false});act(()=>window.dispatchEvent(new Event('offline')));expect(screen.getByRole('button',{name:'Indisponible'})).toBeVisible();expect(screen.queryByRole('button',{name:'2 en ligne'})).toBeNull();});
it('affiche Indisponible si la lecture échoue, jamais zéro inventé',async()=>{vi.mocked(lireVisites).mockRejectedValue(Error('Connexion coupée'));await ouvrir();await screen.findByRole('button',{name:'Indisponible'});expect(screen.queryByRole('button',{name:'0 en ligne'})).toBeNull();});
