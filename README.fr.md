<div align="center">
  <img src="docs/assets/orbit-banner.svg" width="100%" alt="Orbit Game Library">
  <h1>Orbit — Bibliothèque de jeux</h1>
  <p><strong>Un catalogue de jeux moderne, accessible directement depuis ton navigateur.</strong></p>
  <p>Explore les métadonnées du catalogue FitGirl, découvre les prochains titres et compare la popularité Steam, sans compte ni installation.</p>
  <p><a href="https://mrluxy.github.io/orbit-game-library/"><img src="https://img.shields.io/badge/OUVRIR_ORBIT-8E72ED?style=for-the-badge&logo=github&logoColor=white" alt="Ouvrir Orbit"></a> <a href="README.md"><img src="https://img.shields.io/badge/ENGLISH-29243C?style=for-the-badge" alt="English"></a></p>
</div>

Orbit est une interface indépendante de découverte et de consultation de **métadonnées de jeux**, inspirée des bibliothèques de jeux de bureau. Ce n'est ni un lanceur, ni un installateur, ni un service d'échange de fichiers. Aucun fichier de jeu ni lien direct de téléchargement n'est distribué.

## Aperçu

<img src="docs/assets/catalogue.jpg" width="100%" alt="Catalogue Orbit, navigation, filtres et jaquettes">

<img src="docs/assets/game-detail.jpg" width="100%" alt="Fiche détaillée Orbit, bandeau cinématique et captures">

## Fonctionnalités

- **Bibliothèque** : cartes verticales, liste et bento, jaquettes, recherche avec suggestions, filtres de genres combinables ET/OU, tri et pagination.
- **Fiches détaillées** : bandeau cinématique aléatoire, synopsis, genres, informations éditeur, galerie de captures et liens vers les boutiques officielles.
- **Favoris locaux** : préférences et favoris conservés dans le navigateur, sans compte.
- **Nouveautés en direct** : actualisation lorsque l'onglet est visible, sans perturber la lecture d'une fiche.
- **Prochains repacks** : liste des titres annoncés, enrichie de métadonnées Steam lorsque la correspondance est fiable.
- **Actualités et annonces** : une rubrique indépendante, qui ne se mélange pas aux jeux.
- **Classements** : popularité rapportée par la source et joueurs Steam, avec date de mesure, couverture et rang des entrées effectivement mesurées.
- **Interface responsive** : pensée pour ordinateur et téléphone.

Les titres annoncés n'ont pas de date de publication garantie. Les classements partiels sont signalés ; une valeur inconnue n'est jamais assimilée à zéro.

## Langues

Interface disponible en français, anglais, hindi, filipino, portugais brésilien, arabe et bengali. La langue du navigateur est détectée et peut être modifiée à tout moment. Les titres et descriptions externes restent dans leur langue source si nécessaire ; Wikipédia privilégie la langue choisie.

## Lancer Orbit localement

```bash
git clone https://github.com/mrluxy/orbit-game-library.git
cd orbit-game-library
python3 -m http.server 8000
```

Ouvrir [localhost:8000](http://localhost:8000). Sous Windows, utiliser éventuellement `py -m http.server 8000`.

Aucun paquet, compte ou clé n'est requis pour l'interface. Une connexion internet est nécessaire pour les données et illustrations externes. Le menu **Préférences** permet de choisir le catalogue principal ou le mode démo. Trois affichages sont disponibles : cartes verticales, liste et bento.

## Architecture et tests

HTML, CSS et JavaScript natif, hébergés sur GitHub Pages. Les données publiques sont associées à des références officielles lorsque c'est possible ; les instantanés partagés et caches locaux limitent les requêtes. En cas d'échec, l'interface distingue un cache ancien d'une donnée à jour.

```bash
node --test *.test.mjs
node --check app.mjs
python3 -m unittest discover -s scripts -p 'test_*.py'
```

[Architecture technique](docs/architecture.md) · [Signaler un problème](https://github.com/mrluxy/orbit-game-library/issues/new).

## Crédits

Design inspiré de GOG Galaxy et des Apple Human Interface Guidelines. Les informations de jeu et illustrations sont attribuées à leur source, notamment Steam, Wikidata et Wikipédia. Les captures de cette documentation illustrent l'interface ; les visuels des jeux, marques et médias tiers restent la propriété de leurs ayants droit.

Orbit n'est affilié ni à FitGirl, ni à Steam, GOG, Riot Pixels, Wikimedia ou un éditeur.

**[Ouvrir Orbit ↗](https://mrluxy.github.io/orbit-game-library/)**
