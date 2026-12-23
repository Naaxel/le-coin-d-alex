# Le coin d'Alex

App web musicale (projet personnel d'Alex) pour guitaristes et bassistes : analyseur de morceaux, backing track, métronome, accordeur et accords de piano.

- **Analyseur** : grilles d'accords, gammes, histoire du morceau et presets Fender Tone Master Pro.
- **Backing Track** : batterie acoustique, basse et guitare rythmique sur la grille, accord en cours mis en évidence.
- **Métronome** : tempo au doigt (règle glissable avec inertie), grand Tap tempo, mode Batterie (styles et séquenceur Kick/Caisse/Charley), accents, subdivisions, accélérateur, mesures muettes, polyrythme, préréglages.
- **Accordeur** : détection par le micro, guitare 6 et 7 cordes, basse, ukulélé et mandoline, accordages alternatifs, La de référence réglable.
- **Piano** : dictionnaire d'accords avec diagrammes et doigtés, reconnaissance des accords joués (clavier MIDI USB via Web MIDI, piano à l'écran ou clavier d'ordinateur) et défi par niveaux. Le MIDI fonctionne dans Chrome, Edge et Brave.

Ouvrez `index.html` via GitHub Pages (https) pour que le micro de l'accordeur fonctionne.
Hors de Claude, l'analyse de nouveaux morceaux utilise l'IA de votre choix (Gemini, Mistral, Groq, OpenRouter, OpenAI, Claude API, DeepSeek) avec votre clé : voir le [tuto](tuto-ia.html).


## Nouveautés

- **Boucle A-B et vitesse** sur les vidéos YouTube (lecteur flottant), **vérification automatique des fiches**, **accordages alternatifs** dans les fiches, **mode hors ligne** renforcé.

- **Mon suivi** : statut, avancement par partie, tempo, chrono de pratique, série et calendrier d’activité.
- **Synchronisation** PC ↔ téléphone avec ton compte (morceaux, setlists, suivi, réglages ; les clés d’IA restent sur l’appareil).

- **Analyseur** : le Backing Track est un onglet de l'Analyseur ; transposition et capodastre ; grille modifiable ; partage d'un morceau par lien.
- **Setlist** : tous les morceaux analysés sont gardés ; listes de concert ; **mode Scène** plein écran (grilles géantes qui avancent au tempo, pédalier Bluetooth et glissement du doigt pour changer de morceau).
- **Backing Track** : accélération progressive à chaque tour ; avec un clavier MIDI, l'app vérifie les accords joués.
- **Guitare** : dictionnaire d'accords (plusieurs positions, vérification au micro), entraînement de l'oreille, changements d'accords chronométrés avec historique.
- **Piano** : leçons main gauche et rythmes d'accompagnement.
- **Réglages** : sauvegarde exportable/importable et téléchargement complet pour le hors-ligne.

## Le QG (V2, dossier `groupe/`)

En ligne sur https://naaxel.github.io/qg/ (copie de `groupe/` dans le dépôt Naaxel.github.io). Appli à part, réservée à la vie des groupes et connectée avec un compte Google : répertoire (avancement, votes, étiquettes, commentaires), setlists et setlists automatiques, événements et calendrier, lieux, absences, membres, discussions, cagnotte et sondages. Chacun peut créer autant de groupes qu'il veut. Elle utilise le même projet Firebase que l'appli principale, sans aucun lien ni script commun.

- `js/base.js` : outils communs, navigation par adresse (`#morceaux`, `#evenements/…`) · `js/comptes.js` : connexion et membres · `js/repertoire.js` : morceaux et setlists · `js/vie.js` : accueil, agenda, cagnotte, discussions, sondages · `js/scene.js` : mode scène · `js/admin.js` : liste des groupes et console d'administration (`#admin`, compte du créateur seulement)
- Données : sous-collections de `bands/{id}`, décrites en tête de `repertoire.js` et `vie.js` ; `people` (fiche de chaque compte) et `blocked` (comptes bloqués) pour la console. Accès contrôlé par `firestore.rules`, à publier dans la console Firebase après chaque changement.
- `sw.js` : la mise en ligne ajoute une empreinte du contenu au nom du cache et aux adresses des scripts, pour qu'une mise à jour arrive d'un bloc.

## Crédits sons
- Batterie : Virtuosity Drums © Versilian Studios, licence CC0 (domaine public).
- Guitare, basse et kit de secours : Fluid (R3) SoundFont © Frank Wen, licence MIT ; conversion MIDI.js par Benjamin Gleitzman (midi-js-soundfonts), licence CC BY 3.0.

## Mentions
Projet personnel non affilié à Fender, Marshall, Vox, Mesa/Boogie, Roland ou EVH. Les noms de marques et de modèles sont cités uniquement pour décrire des réglages.
Les grilles d'accords sont indicatives ; aucune parole ni partition protégée n'est incluse.

## Organisation du code

- `index.html` : la page (structure HTML)
- `css/tailwind.css` : styles Tailwind compilés · `css/app.css` : styles propres à l'appli
- `js/01-base.js` … `js/09-jams-lecteur.js` : la logique, découpée par partie (audio, métronome, accordeur, fiche, piano, bibliothèque et cours, comptes, suivi, jams et lecteur vidéo), chargée dans l'ordre
- `sw.js` : fonctionnement hors ligne · `android/` : l'appli Android
