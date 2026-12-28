import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryHistory, createRootRoute, createRoute, createRouter, Link, Outlet, RouterProvider } from "@tanstack/react-router";
import { afterEach, expect, it, vi } from "vitest";
import { Bulle } from "@/components/site/Bulle";
vi.mock("@/components/site/bulles-moteur",()=>({inscrireBulle:(e:HTMLElement)=>{e.classList.add("vue","actif","boucle");return ()=>{};},securiserBulle:(e:HTMLElement)=>{e.dataset['secours']='true';}}));
afterEach(cleanup);
it("a promo click and ten category changes keep the same bubble and its animation classes",async()=>{
 const racine=createRootRoute({component:Outlet});
 const catalogue=createRoute({getParentRoute:()=>racine,path:'/catalogue',validateSearch:(s:Record<string,unknown>)=>({cat:typeof s['cat']==='string'?s['cat']:''}),component:()=> <><Bulle titre="Promo" prix="10 €" couleur="bleu" typePhoto="sans_fond" photos={[]} lien={{cat:'ch'}} promo/><Link to="/catalogue" search={{cat:'sa'}} resetScroll={false}>Sacs</Link><Link to="/catalogue" search={{cat:'ch'}} resetScroll={false}>Chaussures</Link></>});
 const router=createRouter({routeTree:racine.addChildren([catalogue]),history:createMemoryHistory({initialEntries:['/catalogue']})});
 await router.load();render(<RouterProvider router={router}/>);const avant=await screen.findByTestId('bulle');
 await act(async()=>{fireEvent.click(avant);});await waitFor(()=>expect(avant).toHaveAttribute('data-status','active'));
 for(let i=0;i<10;i++){const lien=screen.getByRole('link',{name:i%2?'Chaussures':'Sacs'});await act(async()=>{fireEvent.click(lien);});await waitFor(()=>expect(lien).toHaveAttribute('data-status','active'));expect(screen.getByTestId('bulle')).toBe(avant);expect(avant).toHaveClass('vue','actif','boucle');}
});
