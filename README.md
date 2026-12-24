# Orbit — bibliothèque de jeux

Interface de découverte de métadonnées, statique, sans backend, sans compte, sans téléchargement. Design indépendant inspiré des bibliothèques de jeux de bureau. Ce projet n'est affilié ni à une plateforme de jeux ni à un site source tiers.

## Exécution

```sh
python -m http.server 8000
```

Ouvrir http://localhost:8000. Les modules ES nécessitent un serveur HTTP(S). Aucun paquet, clé ou compte nécessaire. Le mode démo ne contacte pas la source de catalogue. L'interface permet de configurer une API publique REST WordPress dont l'utilisation est autorisée. La source est lue directement par le navigateur, sans cookies. Aucun proxy ou contournement de CORS. Si la source ne répond pas, l'app affiche le problème et un éventuel cache local identifié.

- Grille et liste, recherche de titres avec suggestions accessibles clavier, filtres de genres combinables ET/OU, tri et pagination côté API.
- Favoris et préférences dans localStorage (liés à la source) ; cache borné à 25 requêtes.
- Statistiques de publication et taxonomie, pas des téléchargements ni des jeux uniques.
- Métadonnées strictement bornées via `_fields`. Pour les illustrations, les articles de la page courante sont analysés dans un modèle HTML inerte uniquement pour repérer les URL HTTPS d'images admissibles (liste d'hôtes restreinte) ; aucune copie de l'article, aucun lien de téléchargement, aucun fichier de jeu. Les illustrations sont chargées directement depuis leur hôte et restent soumises aux droits des ayants droit. Carte graphique de remplacement si indisponible.
- Fiche d'information : liens de recherche vers des boutiques officielles et recherche de correspondances Wikidata (CC0 ; l'utilisateur vérifie la bonne entité en cas d'ambiguïté), développeurs/éditeurs/genres/plateformes et résumé introductif Wikipédia avec attribution CC BY-SA. Les dates de la source ne sont pas assimilées à une date de sortie.
- Rafraîchissement manuel et à l'ouverture, aucune moisson périodique ni requête de fond. Les résultats peuvent changer entre deux pages.

## Tests et déploiement

```sh
node --test catalog.test.mjs
node --check app.mjs
```

Publier les fichiers statiques `index.html`, `style.css`, `catalog.mjs` et `app.mjs` sur un hébergement compatible. Les sources doivent autoriser les requêtes cross-origin et leur utilisation. Ce projet ne distribue aucun jeu ni fichier ou lien de téléchargement. Respecter les droits et conditions d'utilisation des sources. 

## Interface 0.3

La navigation reprend les principes de collections filtrables de [GOG Galaxy](https://www.gog.com/galaxy) ; les suggestions et les contrôles de révélation progressive suivent les idées des [Apple HIG Search fields](https://developer.apple.com/design/human-interface-guidelines/search-fields) et [Disclosure controls](https://developer.apple.com/design/human-interface-guidelines/disclosure-controls). La fiche affiche d’abord la jaquette, les tags, le synopsis et les données de jeu ; les liens de recherche et dates de publication sont dans un bloc replié. Les homonymes exigent un choix. Le mode ET utilise le vrai opérateur REST WordPress `tags[operator]=AND`.

## Interface 0.4

- Tri explicite des tags : fréquence d’usage ou ordre alphabétique, sans manipuler le nombre de résultats.
- Normalisation des variantes éditoriales pour la recherche encyclopédique (par ex. « The Witcher 3: Wild Hunt – Complete Edition – GOG/Steam v4.00 »), titre du catalogue conservé.
- Galerie de captures d’écran distantes Riot Pixels, extraction bornée depuis les métadonnées/HTML inerte de la page, agrandissement et navigation au clavier. Pas de stockage des fichiers ni accès à des liens de téléchargement.
- Liens vers les fiches des boutiques officielles Steam/GOG si les identifiants Wikidata validés existent, sinon vers une recherche explicitement indiquée.
- Popularité des jeux : les compteurs de publications et de tags issus de WordPress ne sont pas des mesures de popularité. Un classement fiable nécessite des mesures autorisées, des identités de jeu vérifiées et une couverture explicite. Aucun classement fictif.

## Interface 0.4.2

- Normalisation des alias GTA et des suffixes Legacy/Enhanced pour l’identification de la fiche du jeu de base. Le titre source est conservé.
- Aperçu animé facultatif : image GIF admissible ou microtrailer WebM provenant du CDN officiel Steam. Les métadonnées EBML sont lues par plages exactes d’octets, avant tout accès au flux visuel. Le lecteur ne charge la vidéo que si les entrées Tracks confirment qu’il n’existe aucune piste audio. Échec de vérification, format inconnu ou CORS indisponible : aperçu non affiché. La lecture s’arrête à la fermeture de la fiche et respecte la préférence de réduction des animations.
- Provenance du catalogue identifiable par numéro d’article et hôte. Aucun lien de téléchargement de copies non autorisées.

## Interface 0.4.3

- Bandeau cinématique : capture originale du jeu en arrière-plan, dégradé pour la lisibilité, jaquette, titre principal et mention d’édition séparée.
- Attribution de l’article d’origine via le champ WordPress canonique `link`, validé sur la même origine et distinct des liens officiels de boutique. Aucun lien direct vers un fichier ou un torrent.

## Interface 0.4.5

La capture d’arrière-plan est tirée au hasard à chaque ouverture d’une fiche. Si plusieurs captures sont disponibles, la précédente est exclue ; une fiche qui n’en a qu’une la conserve.

### Popularité (0.5)

- Deux tris globaux sur le **sous-ensemble classé**, joueurs Steam simultanés et pic 24 h, à partir du Top 100 mondial publié par [Steam](https://store.steampowered.com/charts/mostplayed). Le cache partagé expose la date, la couverture et les entrées correspondantes ; la pagination intervient **après** filtrage et tri. Une absence du Top 100 ou une correspondance incertaine n'est jamais un zéro.
- Rapprochement conservateur par titre normalisé exact, sans correspondance approximative. GTA V Legacy et Enhanced restent distincts. Il s'agit de joueurs Steam, pas de ventes ni de téléchargements du catalogue.
- Actualisation par GitHub Actions sur runner standard public, toutes les six heures ; un cache de métadonnées publiques est rafraîchi de manière incrémentale et réconcilié intégralement chaque semaine. Échec ou index incomplet : la publication conserve le dernier résultat. Le navigateur lit uniquement le petit JSON validé de la branche `popularity-data`, et conserve son dernier cache local.
- Les compteurs d’origine sont consultables à la demande dans la fiche. Leur intégration se limite aux données autorisées, sans proxy ni requête aux trackers. Les mesures du catalogue et de Steam restent distinctes.

### Popularité source (0.5.1)

Les compteurs de la source ne peuvent être intégrés qu’avec l’autorisation requise. Chaque mesure doit être validée avant publication ; une absence, plusieurs mesures incompatibles pour un article ou une valeur incertaine ne sont jamais assimilées à zéro. L’index ne contient ni fichier de jeu, ni lien direct de téléchargement.

- **Popularité source · completed** : valeur rapportée par la source, décroissante ; activité rapportée comme départage. Mesures de 14 jours maximum.
- **Activité source · seeds + peers** : somme de deux compteurs rapportés, sans prétendre mesurer les utilisateurs uniques. Mesures de 48 heures maximum.
- Les tris s'appliquent à l'intégralité des entrées mesurées avant filtre et pagination ; la couverture et le caractère partiel sont visibles. La date de mesure réelle est issue de l'âge indiqué dans le badge, distincte de la récupération.
- Le cache source partagé est séparé du cache Steam. Les mesures sont rafraîchies suivant un rythme borné, avec temporisation en cas de refus ou d’indisponibilité et arrêt en cas d’autorisation refusée. La couverture se construit progressivement.
- Tests locaux : `node --test catalog.test.mjs popularity.test.mjs source-popularity.test.mjs` et `cd scripts && python3 -m unittest -v test_read_source_stats.py`. Les opérations de maintenance exigent l’autorisation du fournisseur.

### Fiches de jeu (0.5.2)

Réorganisation de la fiche en une page éditoriale : bandeau cinématique et favori, synopsis et galerie de captures au premier plan, informations et liens compacts sur le côté. Les deux sources de popularité sont réunies dans un seul groupe, avec leurs dates et unités distinctes. Les chiffres mesurés sont également recherchés à l'ouverture depuis une vue non classée. L'image de compteurs originale, l'aperçu animé et les métadonnées de publication sont accessibles à la demande ; en cas de correspondance encyclopédique ambiguë, le choix reste apparent. La galerie s'affiche en grille sur ordinateur, en bandeau horizontal défilant sur téléphone. Références de conception : [aperçu rapide GOG Galaxy](https://www.gog.com/news/gog_galaxy_update_check_out_the_improvements_weve_implemented_so_far_in_2023), [Apple HIG Layout](https://developer.apple.com/design/human-interface-guidelines/layout) et [Disclosure controls](https://developer.apple.com/design/human-interface-guidelines/disclosure-controls). Aucune modification du collecteur ni du calcul des classements.

La version 0.5.3 priorise le bloc de popularité dans la colonne secondaire. Un [aperçu de test responsive](tests/mobile-preview.html) charge l’interface dans un viewport de largeur réglable, sans modifier l’affichage public normal.

La version 0.5.4 affine l’ergonomie mobile : jaquette alignée avec le titre, boutons courts, synopsis dont on peut déplier la suite, et défilement limité à la fiche lorsqu’elle est ouverte.


### Fiches et popularité (0.5.5)

Aperçu animé visible directement sur téléphone lorsqu'un média admissible existe, avant les captures ; la vérification d'absence de piste audio reste obligatoire. La correspondance encyclopédique la plus plausible est automatiquement proposée (modifiable). Les tris distinguent explicitement la popularité cumulée FitGirl (completed déclarés), l'activité FitGirl (seeds + peers) et les deux mesures Steam. Les fiches affichent les deux rangs FitGirl globaux **sur les entrées éligibles effectivement mesurées**, calculés avant filtres ou pagination, avec leur dénominateur ; aucun rang n'est inventé pour une entrée non mesurée.


### Veille des nouveautés (0.5.7)

Quand l’onglet est visible, connecté et que le bouton **Direct** est actif, Orbit vérifie la publication la plus récente toutes les deux minutes. Le flux RSS public est lisible en navigation, mais ne renvoie pas d’en-tête CORS pour GitHub Pages ; la veille utilise donc la projection REST WordPress des 24 dernières publications, correspondant aux métadonnées du flux. Pas de proxy. Les onglets masqués ne font pas de vérification ; les onglets d’une même origine partagent un cache de veille et un verrou lorsque disponible. Une erreur entraîne une temporisation progressive. En première page par date décroissante, les nouvelles fiches s’insèrent par une actualisation des résultats, sans rechargement complet ni changement de filtres. Lorsque l’utilisateur lit une fiche, tape une recherche, est sur une autre page ou un classement, la mise à jour attend ou apparaît comme un bouton de nouveautés. Les titres nouvellement publiés sont marqués « Nouveau » pendant 30 minutes. Pas de requête de popularité déclenchée par la veille.

Les deux index de popularité sont mis en cache de manière persistante (IndexedDB, localStorage en repli), avec validité de 30 minutes pour FitGirl et 60 minutes pour Steam. Les requêtes simultanées sont mutualisées dans chaque onglet et, avec Web Locks, entre onglets ; une indisponibilité impose un délai de 15 minutes. Un cache ancien est affiché comme tel. Le collecteur autorisé reste indépendant.
