# RondCraft 🟢⛏️

Un jeu multijoueur en temps réel façon Minecraft, mais avec des **rondins (sphères)** à la place des blocs. Miner, construire et combattre avec d'autres joueurs en direct.

## Contenu du projet

```
rondcraft/
├── server.js          → serveur Node.js (Express + Socket.io), gère le monde partagé
├── package.json        → dépendances du serveur
└── public/
    ├── index.html       → page du jeu
    ├── style.css         → interface (PV, viseur, chat)
    └── client.js         → moteur 3D (Three.js), déplacement, minage, combat
```

## Commandes

- **ZQSD / WASD** : se déplacer
- **Espace** : sauter
- **Souris** : regarder autour
- **Clic gauche** : miner (avec la pioche) ou attaquer (avec l'épée)
- **Clic droit** : poser un bloc
- **1 / 2** : changer d'outil (pioche / épée)
- **Entrée** : ouvrir le chat

## 1. Tester en local

Il te faut [Node.js](https://nodejs.org) (version 18 ou plus) installé sur ton ordinateur.

```bash
cd rondcraft
npm install
npm start
```

Puis ouvre `http://localhost:3000` dans ton navigateur. Ouvre plusieurs onglets pour simuler plusieurs joueurs.

## 2. Héberger le serveur en ligne (obligatoire pour CrazyGames)

CrazyGames héberge uniquement le fichier du jeu (le client), pas de serveur applicatif. Il te faut donc héberger `server.js` ailleurs, par exemple gratuitement sur :

- **Render** (render.com) : crée un "Web Service", connecte ton dépôt GitHub, build command `npm install`, start command `npm start`.
- **Railway** (railway.app) : import du projet, il détecte automatiquement Node.js.

Une fois déployé, tu obtiens une URL du style `https://rondcraft.onrender.com`.

⚠️ Étape importante : dans `public/client.js`, la ligne `const socket = io();` suppose que le client et le serveur sont sur le même domaine. Si tu héberges le client séparément (par ex. directement uploadé sur CrazyGames) et le serveur ailleurs, remplace cette ligne par :

```js
const socket = io('https://TON-SERVEUR.onrender.com');
```

## 3. Publier sur CrazyGames

1. Connecte-toi sur le [portail développeur CrazyGames](https://developer.crazygames.com/games).
2. Crée un nouveau jeu, catégorie **HTML5**.
3. Zippe le contenu du dossier `public/` (avec `index.html` à la racine du zip) et upload-le.
4. CrazyGames demande généralement l'intégration de leur **SDK JavaScript** (pour la pub, le loading screen, etc.) — voir leur documentation "HTML5 SDK" une fois ton jeu créé sur le portail. Ce n'est pas inclus dans ce prototype, à ajouter avant soumission officielle.
5. Renseigne titre, description, vignette, puis soumets pour review.

## Limites actuelles (prototype MVP)

- Monde de taille fixe (32x32), pas de génération infinie par chunks.
- Le monde n'est pas sauvegardé sur disque : un redémarrage du serveur réinitialise les modifications (miner/construire).
- Pas d'inventaire ni de types de blocs multiples à choisir.
- Anti-triche minimal (le serveur vérifie juste la distance pour les coups).
- Rendu par mesh individuel (pas encore optimisé avec `InstancedMesh`) — fonctionne bien jusqu'à quelques milliers de blocs, à optimiser si tu agrandis le monde.

## Pistes d'amélioration

- Sauvegarder le monde dans un fichier JSON ou une base de données.
- Ajouter un inventaire et plusieurs types de blocs (bois, pierre, etc.).
- Génération procédurale par chunks chargés dynamiquement.
- Système de vagues / objectifs de jeu pour donner un but au combat.
