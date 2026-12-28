import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { TaillesProduit } from "@/components/admin/TaillesProduit";

vi.mock("@tanstack/react-start", () => ({ useServerFn: (fonction: unknown) => fonction }));
vi.mock("@/lib/produits-admin.functions", () => ({
  modifierLaTaille: vi.fn(async () => ({
    etat: "ok",
    tailles: ["M", "XXL"],
    stocks: { M: 1, XXL: 0 },
  })),
  appliquerAuLot: vi.fn(),
}));
vi.mock("@/components/admin/donnees", () => ({ chargerStock: vi.fn() }));
afterEach(cleanup);

it("Ajouter une taille ne soumet jamais la fiche du produit", async () => {
  const enregistrerFiche = vi.fn();
  const taillesAjoutees = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          enregistrerFiche();
        }}
      >
        <TaillesProduit
          id="00000000-0000-4000-8000-000000000001"
          tailles={["M"]}
          stocksLus={{ M: 1 }}
          valeurs={{ M: 1 }}
          unique={false}
          visible
          seuil={1}
          indisponible={false}
          onChange={vi.fn()}
          onTailles={taillesAjoutees}
          onCacher={vi.fn()}
        />
      </form>
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: /^Ajouter une taille$/ }));
  fireEvent.change(screen.getByLabelText("Nouvelle taille", { exact: true }), {
    target: { value: "xxl" },
  });
  fireEvent.click(screen.getByRole("button", { name: /^Ajouter$/ }));
  await waitFor(() => expect(taillesAjoutees).toHaveBeenCalledWith(["M", "XXL"], { M: 1, XXL: 0 }));
  expect(enregistrerFiche).not.toHaveBeenCalled();
});
