import {useLanguePanel} from "./langue-panel";
import {a as traduirePanel} from "./langue-panel";
import { PhotoProduit } from "@/components/PhotoProduit";

/** Photo d'un article, dans le même cadre que les autres écrans. */
export function Vignette({ photo, classes }: { photo: string | null; classes: string }) {
useLanguePanel();

  return <PhotoProduit photo={photo} sizes="80px" className={`${classes} shrink-0 bg-muted`} loading="lazy" iconeClassName="size-5">
    {photo ? null : <span className="sr-only">{traduirePanel("Sans photo")}</span>}
  </PhotoProduit>;
}
