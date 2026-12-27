# Filon

Un jeu de minage pour navigateur et Android. On reste appuyé sur un bloc, une taupe creuse, et plus on descend, plus la roche est dure et rapporte. Toutes les minutes environ, un événement anime la mine : minerais x2, blocs explosifs, pluie de pépites... Le cœur de la Terre, à 250 m, ouvre un deuxième monde, la Lune, où la taupe saute. Toutes les deux couches, un gardien bloque la route : un monstre à vaincre en 30 secondes en visant sa cible. L'argent gagné achète des améliorations, des pouvoirs et des générateurs passifs. Un cadeau attend chaque jour, de plus en plus gros sur 7 jours.

## Jouer en local

Aucune installation : ouvrir `index.html` dans un navigateur.

Au clavier : flèches pour viser, espace pour creuser, `1` `2` pour les pouvoirs, `3` pour le minage auto.

## Organisation du code

| Fichier | Rôle |
| --- | --- |
| `js/config.js` | Tous les réglages d'équilibrage : prix, couches, minerais, générateurs |
| `js/core.js` | Règles du jeu et sauvegarde, sans affichage |
| `js/render.js` | Dessin de la mine (canvas) |
| `js/ui.js` | Panneaux, commandes et boucle principale |
| `js/events.js` | Bonus qui rebondissent à l'écran |
| `js/drops.js` | Pépites et voleur des événements de la mine |
| `android/.../BoutiquePlugin.java` | Achats Google Play et vidéos récompensées, seulement sur Android |
| `js/audio.js` | Sons synthétisés |
| `css/style.css` | Styles |
| `fonts/` | Police Rubik (licence OFL), pour jouer hors connexion |
| `android/` | Projet Android, qui embarque le jeu sans le modifier |

La partie est enregistrée dans le navigateur (`localStorage`). Le menu du jeu fournit un code pour la déplacer.

## Version Android

L'application affiche exactement le même jeu, grâce à [Capacitor](https://capacitorjs.com). Il n'y a qu'un seul code à modifier. Il faut Node.js 24 et Android Studio.

```sh
npm install        # la première fois
npm run android    # copie le jeu dans le projet Android, à refaire après chaque changement
npx cap open android
```

Le bouton « Run » d'Android Studio lance le jeu sur un téléphone branché.

### Achats et vidéos

Les packs de diamants bleus et la récompense des vidéos se règlent dans `store`, dans `js/config.js`. Chaque pack doit exister dans la Play Console, comme produit ponctuel avec le même identifiant. C'est là que se règle le prix.

Les deux identifiants AdMob se placent en haut de `android/app/build.gradle`. Tant qu'ils sont vides, l'application montre les pubs de test de Google : ne la publie pas dans cet état. La version de développement ne montre toujours que des pubs de test.

### Envoyer une version

Pour une version à envoyer sur le Play Store, place la clé de signature et `keystore.properties` dans `android/`, augmente `versionCode` dans `android/app/build.gradle`, puis lance `./gradlew bundleRelease` dans `android/`. La clé ne doit jamais être ajoutée au dépôt.
