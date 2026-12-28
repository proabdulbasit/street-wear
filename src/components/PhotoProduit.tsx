import { ImageOff } from "lucide-react";
import type { ReactNode } from "react";

import { sourcesPhoto } from "@/lib/photos";
import { cn } from "@/lib/utils";

/** Photo produit : cadrage de l'écran conservé ; entier seulement sur demande explicite. */
export function PhotoProduit({
  photo,
  className,
  sizes,
  alt = "",
  loading,
  fetchPriority,
  children,
  ajustement = "remplir",
  iconeClassName = "size-6",
  videClassName = "text-muted-foreground",
}: {
  photo: string | null;
  className?: string;
  sizes: string;
  alt?: string;
  loading?: "lazy" | "eager";
  fetchPriority?: "high" | "low" | "auto";
  children?: ReactNode;
  ajustement?: "remplir" | "entier";
  iconeClassName?: string;
  videClassName?: string;
}) {
  return (
    <span
      className={cn("photo-produit", className)}
      data-photo-produit
      data-ajustement={ajustement}
    >
      {photo ? (
        <img
          {...sourcesPhoto(photo, sizes)}
          alt={alt}
          {...(loading ? { loading } : {})}
          {...(fetchPriority ? { fetchPriority } : {})}
          decoding="async"
          draggable={false}
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            objectFit: ajustement === "entier" ? "contain" : "cover",
            objectPosition: "center",
          }}
        />
      ) : (
        <span className={cn("absolute inset-0 grid place-items-center", videClassName)}>
          <ImageOff className={iconeClassName} aria-hidden />
        </span>
      )}
      {children}
    </span>
  );
}
