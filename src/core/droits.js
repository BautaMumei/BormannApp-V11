// Un seul endroit décide de ce qu'un profil peut voir ou faire à l'écran.
// Aujourd'hui toute l'équipe a les mêmes droits, sauf la gestion. Quand il y aura des comptes par personne,
// ces règles liront le profil ; la base devra appliquer les mêmes, car masquer un bouton ne protège rien.
const REGLES = {
  voir_montants: () => true,
  gerer_raccourcis: () => true,
  gestion: (p) => !!p.gestion,
};
export const peut = (profil, action) => !!REGLES[action]?.(profil);
