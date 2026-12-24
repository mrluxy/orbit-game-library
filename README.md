# Orbit — bibliothèque de jeux

Interface de découverte de métadonnées, statique, sans backend, sans compte, sans téléchargement. Design indépendant inspiré des bibliothèques de jeux de bureau. Ce projet n'est affilié ni à une plateforme de jeux ni à un site source tiers.

## Exécution

```sh
python -m http.server 8000
```

Ouvrir http://localhost:8000. Les modules ES nécessitent un serveur HTTP(S). Aucun paquet, clé ou compte nécessaire. Le mode démo ne contacte pas la source de catalogue. L'interface permet de configurer une API publique REST WordPress dont l'utilisation est autorisée. La source est lue directement par le navigateur, sans cookies. Aucun proxy ou contournement de CORS. Si la source ne répond pas, l'app affiche le problème et un éventuel cache local identifié.

- Grille et liste, recherche de titres, genre/tag, tri et pagination côté API.
- Favoris et préférences dans localStorage (liés à la source) ; cache borné à 25 requêtes.
- Statistiques de publication et taxonomie, pas des téléchargements ni des jeux uniques.
- Noms et index seulement via `_fields`; pas de lecture du corps des articles, d'URL de téléchargement ou de médias tiers. Cartes graphiques originales générées en CSS.
- Fiche d'information : liens de recherche vers des boutiques officielles et recherche facultative de correspondances Wikidata (CC0 ; l'utilisateur vérifie la bonne entité). Les dates de la source ne sont pas assimilées à une date de sortie.
- Rafraîchissement manuel et à l'ouverture, aucune moisson périodique ni requête de fond. Les résultats peuvent changer entre deux pages.

## Tests et déploiement

```sh
node --test catalog.test.mjs
node --check app.mjs
```

Publier les fichiers statiques `index.html`, `style.css`, `catalog.mjs` et `app.mjs` sur un hébergement compatible. Les sources doivent autoriser les requêtes cross-origin et leur utilisation. Ce projet ne distribue aucun jeu ni fichier ou lien de téléchargement. Respecter les droits et conditions d'utilisation des sources. 
