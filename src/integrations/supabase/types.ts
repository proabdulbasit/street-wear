export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      admins: {
        Row: {
          cree_le: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cree_le?: string
          user_id: string
        }
        Update: {
          cree_le?: string
          user_id?: string
        }
        Relationships: []
      }
      apparence: {
        Row: {
          bouton_langue: boolean
          couleur_accent: string
          couleur_fond: string
          couleur_noir: string
          description: string
          description_en: string
          description_nl: string
          icone: string | null
          id: boolean
          image_partage: string | null
          langue_depart: string
          livraison_active: boolean
          livraison_min_articles: number
          logo: string | null
          message_debut_whatsapp: string
          message_debut_whatsapp_en: string
          message_debut_whatsapp_nl: string
          message_fin_whatsapp: string | null
          message_fin_whatsapp_en: string
          message_fin_whatsapp_nl: string
          nom_site: string
          retrait_actif: boolean
          seuil_derniere: number
          valeurs_depart: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          bouton_langue?: boolean
          couleur_accent?: string
          couleur_fond?: string
          couleur_noir?: string
          description?: string
          description_en?: string
          description_nl?: string
          icone?: string | null
          id?: boolean
          image_partage?: string | null
          langue_depart?: string
          livraison_active?: boolean
          livraison_min_articles?: number
          logo?: string | null
          message_debut_whatsapp?: string
          message_debut_whatsapp_en?: string
          message_debut_whatsapp_nl?: string
          message_fin_whatsapp?: string | null
          message_fin_whatsapp_en?: string
          message_fin_whatsapp_nl?: string
          nom_site?: string
          retrait_actif?: boolean
          seuil_derniere?: number
          valeurs_depart?: NonNullable<Json>
        }
        Update: {
          bouton_langue?: boolean
          couleur_accent?: string
          couleur_fond?: string
          couleur_noir?: string
          description?: string
          description_en?: string
          description_nl?: string
          icone?: string | null
          id?: boolean
          image_partage?: string | null
          langue_depart?: string
          livraison_active?: boolean
          livraison_min_articles?: number
          logo?: string | null
          message_debut_whatsapp?: string
          message_debut_whatsapp_en?: string
          message_debut_whatsapp_nl?: string
          message_fin_whatsapp?: string | null
          message_fin_whatsapp_en?: string
          message_fin_whatsapp_nl?: string
          nom_site?: string
          retrait_actif?: boolean
          seuil_derniere?: number
          valeurs_depart?: NonNullable<Json>
        }
        Relationships: []
      }
      banderole: {
        Row: {
          couleur: string
          created_at: string
          duree: number
          fond: string
          id: boolean
          texte_en: string
          texte_fr: string
          texte_nl: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          couleur: string
          created_at?: string
          duree: number
          fond: string
          id?: boolean
          texte_en?: string
          texte_fr: string
          texte_nl?: string
          updated_at?: string
        }
        Update: {
          couleur?: string
          created_at?: string
          duree?: number
          fond?: string
          id?: boolean
          texte_en?: string
          texte_fr?: string
          texte_nl?: string
          updated_at?: string
        }
        Relationships: []
      }
      bulle_photos: {
        Row: {
          bulle_id: string
          centre_x: number
          centre_y: number
          chemin: string
          hauteur: number | null
          id: string
          largeur: number | null
          ordre: number
          place: string
          zoom: number
        }
        ComputedFields: never
        Insert: {
          bulle_id: string
          centre_x?: number
          centre_y?: number
          chemin: string
          hauteur?: number | null
          id?: string
          largeur?: number | null
          ordre?: number
          place?: string
          zoom?: number
        }
        Update: {
          bulle_id?: string
          centre_x?: number
          centre_y?: number
          chemin?: string
          hauteur?: number | null
          id?: string
          largeur?: number | null
          ordre?: number
          place?: string
          zoom?: number
        }
        Relationships: [
          {
            foreignKeyName: "bulle_photos_bulle_id_fkey"
            columns: ["bulle_id"]
            isOneToOne: false
            referencedRelation: "bulles"
            referencedColumns: ["id"]
          },
        ]
      }
      bulles: {
        Row: {
          actif: boolean
          categorie_id: string | null
          couleur: string
          id: string
          lien: string | null
          ordre: number
          pack_id: string | null
          prix_centimes: number | null
          reglages_visuels: NonNullable<Json>
          sous_titre: string | null
          sous_titre_en: string
          sous_titre_nl: string
          titre: string
          titre_en: string
          titre_nl: string
          type: string
          type_photo: string
        }
        ComputedFields: never
        Insert: {
          actif?: boolean
          categorie_id?: string | null
          couleur?: string
          id?: string
          lien?: string | null
          ordre?: number
          pack_id?: string | null
          prix_centimes?: number | null
          reglages_visuels?: NonNullable<Json>
          sous_titre?: string | null
          sous_titre_en?: string
          sous_titre_nl?: string
          titre: string
          titre_en?: string
          titre_nl?: string
          type: string
          type_photo?: string
        }
        Update: {
          actif?: boolean
          categorie_id?: string | null
          couleur?: string
          id?: string
          lien?: string | null
          ordre?: number
          pack_id?: string | null
          prix_centimes?: number | null
          reglages_visuels?: NonNullable<Json>
          sous_titre?: string | null
          sous_titre_en?: string
          sous_titre_nl?: string
          titre?: string
          titre_en?: string
          titre_nl?: string
          type?: string
          type_photo?: string
        }
        Relationships: [
          {
            foreignKeyName: "bulles_categorie_id_fkey"
            columns: ["categorie_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bulles_pack_id_fkey"
            columns: ["pack_id"]
            isOneToOne: false
            referencedRelation: "packs"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          actif: boolean
          conseil_taille: boolean
          filtre_modele: boolean
          id: string
          mot_en: string
          mot_fr: string
          mot_nl: string
          nom_en: string
          nom_fr: string
          nom_nl: string
          ordre: number
          pluriel_en: string
          pluriel_fr: string
          pluriel_nl: string
          prefixe: string
          tailles: string[]
          type_taille: string
        }
        ComputedFields: never
        Insert: {
          actif?: boolean
          conseil_taille?: boolean
          filtre_modele?: boolean
          id?: string
          mot_en?: string
          mot_fr?: string
          mot_nl?: string
          nom_en?: string
          nom_fr: string
          nom_nl: string
          ordre?: number
          pluriel_en?: string
          pluriel_fr?: string
          pluriel_nl?: string
          prefixe: string
          tailles?: string[]
          type_taille: string
        }
        Update: {
          actif?: boolean
          conseil_taille?: boolean
          filtre_modele?: boolean
          id?: string
          mot_en?: string
          mot_fr?: string
          mot_nl?: string
          nom_en?: string
          nom_fr?: string
          nom_nl?: string
          ordre?: number
          pluriel_en?: string
          pluriel_fr?: string
          pluriel_nl?: string
          prefixe?: string
          tailles?: string[]
          type_taille?: string
        }
        Relationships: []
      }
      codes_promo: {
        Row: {
          actif: boolean
          code: string
          cumul_pack: boolean
          fin: string | null
          id: string
          max_utilisations: number | null
          type: string
          utilisations: number
          valeur: number
        }
        ComputedFields: never
        Insert: {
          actif?: boolean
          code: string
          cumul_pack?: boolean
          fin?: string | null
          id?: string
          max_utilisations?: number | null
          type: string
          utilisations?: number
          valeur: number
        }
        Update: {
          actif?: boolean
          code?: string
          cumul_pack?: boolean
          fin?: string | null
          id?: string
          max_utilisations?: number | null
          type?: string
          utilisations?: number
          valeur?: number
        }
        Relationships: []
      }
      commande_articles: {
        Row: {
          commande_id: string
          id: string
          nom: string
          ordre: number
          photo: string | null
          prix_centimes: number
          produit_id: string | null
          quantite: number
          reference: string
          taille: string
        }
        ComputedFields: never
        Insert: {
          commande_id: string
          id?: string
          nom: string
          ordre?: number
          photo?: string | null
          prix_centimes: number
          produit_id?: string | null
          quantite?: number
          reference: string
          taille: string
        }
        Update: {
          commande_id?: string
          id?: string
          nom?: string
          ordre?: number
          photo?: string | null
          prix_centimes?: number
          produit_id?: string | null
          quantite?: number
          reference?: string
          taille?: string
        }
        Relationships: [
          {
            foreignKeyName: "commande_articles_commande_id_fkey"
            columns: ["commande_id"]
            isOneToOne: false
            referencedRelation: "commandes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commande_articles_produit_id_fkey"
            columns: ["produit_id"]
            isOneToOne: false
            referencedRelation: "produits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commande_articles_produit_id_fkey"
            columns: ["produit_id"]
            isOneToOne: false
            referencedRelation: "produits_admin"
            referencedColumns: ["id"]
          },
        ]
      }
      commandes: {
        Row: {
          adresse: string | null
          cle_unique: string
          code: string | null
          code_copie: Json | null
          code_postal: string | null
          cree_le: string
          id: string
          langue: string
          message: string
          mode: string
          numero: number
          pack_copie: Json | null
          packs_regles: NonNullable<Json>
          precision: string | null
          prenom: string
          remise_code: number
          remise_pack: number
          sous_total: number
          statut: string
          telephone: string | null
          total: number
          validee_le: string | null
          version: number
          ville: string | null
        }
        ComputedFields: never
        Insert: {
          adresse?: string | null
          cle_unique: string
          code?: string | null
          code_copie?: Json | null
          code_postal?: string | null
          cree_le?: string
          id?: string
          langue?: string
          message?: string
          mode: string
          numero?: number
          pack_copie?: Json | null
          packs_regles?: NonNullable<Json>
          precision?: string | null
          prenom: string
          remise_code?: number
          remise_pack?: number
          sous_total: number
          statut?: string
          telephone?: string | null
          total: number
          validee_le?: string | null
          version?: number
          ville?: string | null
        }
        Update: {
          adresse?: string | null
          cle_unique?: string
          code?: string | null
          code_copie?: Json | null
          code_postal?: string | null
          cree_le?: string
          id?: string
          langue?: string
          message?: string
          mode?: string
          numero?: number
          pack_copie?: Json | null
          packs_regles?: NonNullable<Json>
          precision?: string | null
          prenom?: string
          remise_code?: number
          remise_pack?: number
          sous_total?: number
          statut?: string
          telephone?: string | null
          total?: number
          validee_le?: string | null
          version?: number
          ville?: string | null
        }
        Relationships: []
      }
      compteur_commandes: {
        Row: {
          cree_le: string
          id: number
          origine: string
        }
        ComputedFields: never
        Insert: {
          cree_le?: string
          id?: never
          origine: string
        }
        Update: {
          cree_le?: string
          id?: never
          origine?: string
        }
        Relationships: []
      }
      compteurs_reference: {
        Row: {
          dernier: number
          prefixe: string
        }
        ComputedFields: never
        Insert: {
          dernier?: number
          prefixe: string
        }
        Update: {
          dernier?: number
          prefixe?: string
        }
        Relationships: []
      }
      essais_code: {
        Row: {
          cree_le: string
          id: number
          origine: string
        }
        ComputedFields: never
        Insert: {
          cree_le?: string
          id?: never
          origine: string
        }
        Update: {
          cree_le?: string
          id?: never
          origine?: string
        }
        Relationships: []
      }
      marques: {
        Row: {
          cle: string | null
          cree_le: string
          id: string
          modifie_le: string
          nom: string
        }
        ComputedFields: never
        Insert: {
          cle?: never
          cree_le?: string
          id?: string
          modifie_le?: string
          nom: string
        }
        Update: {
          cle?: never
          cree_le?: string
          id?: string
          modifie_le?: string
          nom?: string
        }
        Relationships: []
      }
      pack_lignes: {
        Row: {
          categorie_id: string
          id: string
          ordre: number
          pack_id: string
          produits_autorises: string[]
          quantite: number
        }
        ComputedFields: never
        Insert: {
          categorie_id: string
          id?: string
          ordre?: number
          pack_id: string
          produits_autorises?: string[]
          quantite?: number
        }
        Update: {
          categorie_id?: string
          id?: string
          ordre?: number
          pack_id?: string
          produits_autorises?: string[]
          quantite?: number
        }
        Relationships: [
          {
            foreignKeyName: "pack_lignes_categorie_id_fkey"
            columns: ["categorie_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pack_lignes_pack_id_fkey"
            columns: ["pack_id"]
            isOneToOne: false
            referencedRelation: "packs"
            referencedColumns: ["id"]
          },
        ]
      }
      packs: {
        Row: {
          accroche: string
          actif: boolean
          afficher_bulle: boolean
          afficher_panier: boolean
          debut: string | null
          fin: string | null
          id: string
          nom: string
          ordre: number
          prix_centimes: number
          reglages_barre: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          accroche?: string
          actif?: boolean
          afficher_bulle?: boolean
          afficher_panier?: boolean
          debut?: string | null
          fin?: string | null
          id?: string
          nom: string
          ordre?: number
          prix_centimes: number
          reglages_barre?: NonNullable<Json>
        }
        Update: {
          accroche?: string
          actif?: boolean
          afficher_bulle?: boolean
          afficher_panier?: boolean
          debut?: string | null
          fin?: string | null
          id?: string
          nom?: string
          ordre?: number
          prix_centimes?: number
          reglages_barre?: NonNullable<Json>
        }
        Relationships: []
      }
      produit_photos: {
        Row: {
          affichage: string
          chemin: string
          id: string
          ordre: number
          produit_id: string
        }
        ComputedFields: never
        Insert: {
          affichage?: string
          chemin: string
          id?: string
          ordre?: number
          produit_id: string
        }
        Update: {
          affichage?: string
          chemin?: string
          id?: string
          ordre?: number
          produit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "produit_photos_produit_id_fkey"
            columns: ["produit_id"]
            isOneToOne: false
            referencedRelation: "produits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "produit_photos_produit_id_fkey"
            columns: ["produit_id"]
            isOneToOne: false
            referencedRelation: "produits_admin"
            referencedColumns: ["id"]
          },
        ]
      }
      produit_stocks: {
        Row: {
          id: string
          produit_id: string
          quantite: number
          taille: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          produit_id: string
          quantite?: number
          taille: string
        }
        Update: {
          id?: string
          produit_id?: string
          quantite?: number
          taille?: string
        }
        Relationships: [
          {
            foreignKeyName: "produit_stocks_produit_id_fkey"
            columns: ["produit_id"]
            isOneToOne: false
            referencedRelation: "produits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "produit_stocks_produit_id_fkey"
            columns: ["produit_id"]
            isOneToOne: false
            referencedRelation: "produits_admin"
            referencedColumns: ["id"]
          },
        ]
      }
      produits: {
        Row: {
          categorie_id: string
          conseil_pointure: string | null
          conseil_pointure_en: string
          conseil_pointure_nl: string
          cree_le: string
          id: string
          marque_id: string | null
          modele: string | null
          nom: string
          ordre: number
          prix_centimes: number
          reference: string
          tailles: string[] | null
          visible: boolean
        }
        ComputedFields: never
        Insert: {
          categorie_id: string
          conseil_pointure?: string | null
          conseil_pointure_en?: string
          conseil_pointure_nl?: string
          cree_le?: string
          id?: string
          marque_id?: string | null
          modele?: string | null
          nom: string
          ordre?: number
          prix_centimes: number
          reference: string
          tailles?: string[] | null
          visible?: boolean
        }
        Update: {
          categorie_id?: string
          conseil_pointure?: string | null
          conseil_pointure_en?: string
          conseil_pointure_nl?: string
          cree_le?: string
          id?: string
          marque_id?: string | null
          modele?: string | null
          nom?: string
          ordre?: number
          prix_centimes?: number
          reference?: string
          tailles?: string[] | null
          visible?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "produits_categorie_id_fkey"
            columns: ["categorie_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "produits_marque_id_fkey"
            columns: ["marque_id"]
            isOneToOne: false
            referencedRelation: "marques"
            referencedColumns: ["id"]
          },
        ]
      }
      reglages: {
        Row: {
          boutique_ouverte: boolean
          id: boolean
          numero_whatsapp: string
          photo_fermeture: string | null
          photo_fermeture_mobile: string | null
          photo_fermeture_pc: string | null
          seuil_stock_bas: number
          texte_fermeture: string
          texte_fermeture_en: string
          texte_fermeture_nl: string
        }
        ComputedFields: never
        Insert: {
          boutique_ouverte?: boolean
          id?: boolean
          numero_whatsapp?: string
          photo_fermeture?: string | null
          photo_fermeture_mobile?: string | null
          photo_fermeture_pc?: string | null
          seuil_stock_bas?: number
          texte_fermeture?: string
          texte_fermeture_en?: string
          texte_fermeture_nl?: string
        }
        Update: {
          boutique_ouverte?: boolean
          id?: boolean
          numero_whatsapp?: string
          photo_fermeture?: string | null
          photo_fermeture_mobile?: string | null
          photo_fermeture_pc?: string | null
          seuil_stock_bas?: number
          texte_fermeture?: string
          texte_fermeture_en?: string
          texte_fermeture_nl?: string
        }
        Relationships: []
      }
      textes: {
        Row: {
          cle: string
          en: string
          en_depart: string
          fr: string
          fr_depart: string
          nl: string
          nl_depart: string
          page: string
        }
        ComputedFields: never
        Insert: {
          cle: string
          en?: string
          en_depart?: string
          fr: string
          fr_depart: string
          nl: string
          nl_depart: string
          page?: string
        }
        Update: {
          cle?: string
          en?: string
          en_depart?: string
          fr?: string
          fr_depart?: string
          nl?: string
          nl_depart?: string
          page?: string
        }
        Relationships: []
      }
      villes_retrait: {
        Row: {
          actif: boolean
          id: string
          nom: string
          nom_en: string
          nom_nl: string
          ordre: number
        }
        ComputedFields: never
        Insert: {
          actif?: boolean
          id?: string
          nom: string
          nom_en?: string
          nom_nl?: string
          ordre?: number
        }
        Update: {
          actif?: boolean
          id?: string
          nom?: string
          nom_en?: string
          nom_nl?: string
          ordre?: number
        }
        Relationships: []
      }
      visiteurs_en_ligne: {
        Row: {
          actualise_le: string
          cree_le: string
          fenetre_le: string
          page: string
          panier_non_vide: boolean
          reference: string | null
          signaux: number
          visite_id: string
        }
        ComputedFields: never
        Insert: {
          actualise_le?: string
          cree_le?: string
          fenetre_le?: string
          page: string
          panier_non_vide: boolean
          reference?: string | null
          signaux?: number
          visite_id: string
        }
        Update: {
          actualise_le?: string
          cree_le?: string
          fenetre_le?: string
          page?: string
          panier_non_vide?: boolean
          reference?: string | null
          signaux?: number
          visite_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      produits_admin: {
        Row: {
          categorie_id: string | null
          conseil_pointure: string | null
          cree_le: string | null
          id: string | null
          marque_id: string | null
          modele: string | null
          nom: string | null
          nombre_photos: number | null
          ordre: number | null
          photo: string | null
          prix_centimes: number | null
          reference: string | null
          stock_bas: boolean | null
          stock_total: number | null
          stocks: Json | null
          tailles: string[] | null
          visible: boolean | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "produits_categorie_id_fkey"
            columns: ["categorie_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "produits_marque_id_fkey"
            columns: ["marque_id"]
            isOneToOne: false
            referencedRelation: "marques"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      accueil_enregistrer: {
        Args: {
          p_admin: string
          p_bulles: Json
          p_packs: Json
          p_supprimees: string[]
        }
        Returns: string
      }
      articles_publics: {
        Args: { p_produits: string[] }
        Returns: {
          categorie_id: string
          id: string
          prix_centimes: number
          quantites: number[]
          tailles: string[]
        }[]
      }
      barres_enregistrer: {
        Args: { p_admin: string; p_barres: Json }
        Returns: string
      }
      barres_reglages_enregistrer: {
        Args: { p_admin: string; p_barres: Json }
        Returns: string
      }
      catalogue_marques: {
        Args: {
          p_categorie?: string
          p_marques?: string[]
          p_tailles?: string[]
        }
        Returns: {
          categorie_id: string
          chaussure: boolean
          derniere: boolean
          id: string
          marque_id: string
          marque_nom: string
          modele: string
          nom: string
          photo: string
          photo_entiere: boolean
          prix_centimes: number
          rang: number
          reference: string
          tailles: string[]
          toutes_tailles: string[]
        }[]
      }
      catalogue_public: {
        Args: Record<PropertyKey, never>
        Returns: {
          categorie_id: string
          derniere: boolean
          id: string
          modele: string
          nom: string
          photo: string
          photo_entiere: boolean
          prix_centimes: number
          rang: number
          reference: string
          tailles: string[]
        }[]
      }
      categories_ordonner: { Args: { p_ids: string[] }; Returns: undefined }
      commande_modifier: {
        Args: {
          p_admin: string
          p_articles: Json
          p_calcul: Json
          p_id: string
          p_version: number
        }
        Returns: {
          etat: string
          manques: Json
        }[]
      }
      commande_statut: {
        Args: { p_action: string; p_admin: string; p_id: string }
        Returns: {
          etat: string
          manques: Json
          nouveau_statut: string
        }[]
      }
      commandes_supprimer: {
        Args: { p_admin: string; p_ids: string[] }
        Returns: number
      }
      creer_commande: {
        Args: {
          p_articles: Json
          p_cle: string
          p_commande: Json
          p_message: string
          p_origine: string
        }
        Returns: {
          etat: string
          numero: number
        }[]
      }
      essai_code_promo: {
        Args: { p_code: string; p_origine: string }
        Returns: {
          code: string
          cumul_pack: boolean
          etat: string
          type: string
          valeur: number
        }[]
      }
      fermeture_publique: {
        Args: Record<PropertyKey, never>
        Returns: {
          boutique_ouverte: boolean
          photo_fermeture: string
          texte_fermeture: string
        }[]
      }
      fiche_publique: {
        Args: { p_reference: string }
        Returns: {
          categorie_id: string
          conseil: string
          id: string
          nom: string
          photos: string[]
          photos_entieres: boolean[]
          prix_centimes: number
          quantites: number[]
          reference: string
          tailles: string[]
        }[]
      }
      produit_enregistrer: {
        Args: {
          p_admin: string
          p_champs: Json
          p_id: string
          p_photos: Json
          p_retirer_tailles: boolean
          p_stocks: Json
        }
        Returns: {
          detail: Json
          etat: string
          id: string
        }[]
      }
      produit_supprimer: {
        Args: { p_admin: string; p_id: string }
        Returns: {
          chemins: string[]
          etat: string
        }[]
      }
      produit_taille_modifier: {
        Args: {
          p_action: string
          p_admin: string
          p_attendu: number
          p_produit: string
          p_taille: string
        }
        Returns: {
          detail: Json
          etat: string
        }[]
      }
      produits_compteurs: { Args: Record<PropertyKey, never>; Returns: Json }
      produits_identite: {
        Args: { p_admin: string; p_lignes: Json }
        Returns: number
      }
      produits_lot: {
        Args: { p_action: string; p_admin: string; p_lignes: Json }
        Returns: {
          detail: Json
          etat: string
        }[]
      }
      produits_marque: {
        Args: { p_ids: string[]; p_marque: string }
        Returns: number
      }
      produits_marque_admin: {
        Args: { p_admin: string; p_ids: string[]; p_marque: string }
        Returns: number
      }
      reglages_enregistrer: { Args: { p_actions: Json }; Returns: Json }
      reglages_lire: { Args: Record<PropertyKey, never>; Returns: Json }
      stock_enregistrer: {
        Args: { p_admin: string; p_lignes: Json; p_produit: string }
        Returns: {
          detail: Json
          etat: string
        }[]
      }
      stocks_publics: {
        Args: { p_produits?: string[] }
        Returns: {
          produit_id: string
          quantite: number
          taille: string
        }[]
      }
      visite_signaler: {
        Args: {
          p_page: string
          p_panier: boolean
          p_reference: string
          p_visite: string
        }
        Returns: boolean
      }
      visiteurs_compter: { Args: { p_admin: string }; Returns: Json }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
