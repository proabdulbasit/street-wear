import type { Site } from '@/lib/catalogue.server';
import { useEffect } from 'react';
import { adressePhoto } from '@/lib/photos';

export function FermetureSite({site}:{site:Site}) {
  const mobile = site.fermeture.mobile || site.fermeture.pc || site.fermeture.photo;
  const pc = site.fermeture.pc || site.fermeture.mobile || site.fermeture.photo;
  useEffect(() => {
    document.documentElement.classList.add('bf-bloque');
    return () => document.documentElement.classList.remove('bf-bloque');
  }, []);
  return <main className="bf">
    {mobile && pc ? <picture>
      <source media="(max-aspect-ratio: 3/4)" srcSet={adressePhoto(mobile, 1400)} />
      <img src={adressePhoto(pc, 1400)} alt={site.fermeture.texte} draggable={false} loading="eager" fetchPriority="high" />
    </picture> : <p>{site.fermeture.texte}</p>}
  </main>;
}
