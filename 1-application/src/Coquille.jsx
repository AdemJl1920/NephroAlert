// Coquille.jsx : le cadre commun aux deux espaces (médecin et patient), comme dans la maquette Figma.
// - Coquille : la barre latérale (logo, onglets avec icônes, pied) + le panneau de contenu arrondi
// - EnTete   : la ligne du haut de chaque page (titre, recherche, boutons ronds, avatar)
// - Avatar   : le carré ou le rond avec les initiales
// - enTransition : change d'écran avec une animation douce (View Transitions)
import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { Logo } from './App';
import { Icone } from './Icones';
import { Horloge } from './horloge';

// Le navigateur photographie l'écran, applique le changement, puis anime le passage (animations dans yaqadha.css).
// flushSync force React à afficher le nouvel écran tout de suite, pendant la transition.
// Navigateur trop ancien ou « réduire les animations » activé : changement immédiat.
export function enTransition(changer) {
  const sansAnimation = !document.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (sansAnimation) { changer(); return; }
  document.startViewTransition(() => flushSync(changer));
}

// menu : une liste d'onglets { id, libelle, icone, actif, aller, nombre } ou de titres de section { section }
// espace : 'medecin' (barre teal) ou 'patient' (barre violette)
export function Coquille({ espace, menu, pied, enTete, large, dir, lang, annonce, children }) {
  // Sur téléphone, les onglets sont rangés derrière le bouton ☰
  const [ouvert, setOuvert] = useState(false);
  useEffect(() => {
    if (!ouvert) return;
    const fermer = e => { if (e.key === 'Escape') setOuvert(false); };
    document.addEventListener('keydown', fermer);
    document.body.classList.add('menu-ouvert'); // la page derrière ne défile plus
    return () => { document.removeEventListener('keydown', fermer); document.body.classList.remove('menu-ouvert'); };
  }, [ouvert]);

  return (
    <div className={`cabinet espace-${espace}`} dir={dir} lang={lang}>
      <aside className={ouvert ? 'rail ouvert' : 'rail'}>
        <div className="rail-haut">
          <Logo />
          <button className="burger" aria-label={ouvert ? 'Fermer le menu' : 'Ouvrir le menu'} aria-expanded={ouvert}
            aria-controls={`menu-${espace}`} onClick={() => setOuvert(!ouvert)}>
            <span /><span /><span />
          </button>
        </div>
        <nav id={`menu-${espace}`}>
          {menu.map((o, i) => o.section
            ? <p key={`section-${i}`} className="rail-titre">{o.section}</p>
            : (
              <button key={o.id} className={o.actif ? 'actif' : ''} aria-current={o.actif ? 'page' : undefined}
                onClick={() => { setOuvert(false); o.aller(); }}>
                <Icone nom={o.icone} />
                <span>{o.libelle}</span>
                {o.nombre > 0 && <b className="rail-nombre">{o.nombre}</b>}
              </button>
            ))}
        </nav>
        <div className="rail-pied">{pied}</div>
      </aside>

      <main className={large ? 'contenu large' : 'contenu'}>
        {enTete}
        {children}
      </main>
      {annonce && <div className="annonce" role="status">{annonce}</div>}
    </div>
  );
}

// La ligne du haut : titre à gauche ; recherche, boutons ronds avec pastille et avatar à droite.
// recherche : { valeur, changer, placeholder } ; boutons : [{ icone, libelle, nombre, action }]
export function EnTete({ titre, sousTitre, recherche, boutons = [], utilisateur, avant }) {
  return (
    <header className="entete">
      <div className="entete-titre">
        <h1>{titre}</h1>
        {sousTitre && <p>{sousTitre}</p>}
      </div>
      <div className="entete-outils">
        <Horloge />
        {avant}
        {recherche && (
          <label className="recherche">
            <input type="search" placeholder={recherche.placeholder} aria-label={recherche.placeholder}
              value={recherche.valeur} onChange={e => recherche.changer(e.target.value)} />
            <Icone nom="recherche" />
          </label>
        )}
        {boutons.map(b => (
          <button key={b.icone} className="bouton-rond" onClick={b.action} aria-label={b.libelle} title={b.libelle}>
            <Icone nom={b.icone} />
            {b.nombre > 0 && <span className="pastille">{b.nombre}</span>}
          </button>
        ))}
        {utilisateur && (
          <div className="utilisateur">
            <Avatar nom={utilisateur.nom} couleur={utilisateur.couleur} rond />
            <span><b>{utilisateur.nom}</b><small>{utilisateur.role}</small></span>
          </div>
        )}
      </div>
    </header>
  );
}

// Les initiales d'un nom (« Dr. » ignoré) : « Hichem Jendoubi » -> « HJ »
const initiales = nom => nom.replace(/^Dr\.?\s*/i, '').split(/\s+/).filter(Boolean).slice(0, 2).map(m => m[0].toUpperCase()).join('');

// Une couleur stable par personne (teal ou violet), calculée à partir de son identifiant
export const couleurDe = texte => ([...String(texte)].reduce((s, c) => s + c.charCodeAt(0), 0) % 2 ? 'violet' : 'teal');

export function Avatar({ nom, couleur = 'teal', rond, grand }) {
  return <span className={`avatar ${couleur}${rond ? ' rond' : ''}${grand ? ' grand' : ''}`} aria-hidden="true">{initiales(nom)}</span>;
}
