# Filon

Un jeu de minage pour navigateur. On reste appuyé sur un bloc, une taupe creuse, et plus on descend, plus la roche est dure et rapporte. L'argent gagné achète des améliorations, des pouvoirs et des générateurs passifs.

## Jouer en local

Aucune installation : ouvrir `index.html` dans un navigateur.

Au clavier : flèches pour viser, espace pour creuser, `1` `2` `3` pour les pouvoirs.

## Organisation du code

| Fichier | Rôle |
| --- | --- |
| `js/config.js` | Tous les réglages d'équilibrage : prix, couches, minerais, générateurs |
| `js/core.js` | Règles du jeu et sauvegarde, sans affichage |
| `js/render.js` | Dessin de la mine (canvas) |
| `js/ui.js` | Panneaux, commandes et boucle principale |
| `js/events.js` | Bonus qui rebondissent à l'écran |
| `js/audio.js` | Sons synthétisés |
| `css/style.css` | Styles |

La partie est enregistrée dans le navigateur (`localStorage`). Le menu du jeu fournit un code pour la déplacer.
