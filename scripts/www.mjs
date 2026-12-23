// Copie les fichiers du jeu dans www/, le dossier embarqué dans l'application Android.
import { cpSync, mkdirSync, rmSync } from 'node:fs';

const root = new URL('../', import.meta.url), www = new URL('www/', root);
rmSync(www, { recursive: true, force: true });
mkdirSync(www);
for (const x of ['index.html', 'mise-a-jour.html', 'css', 'js', 'fonts']) cpSync(new URL(x, root), new URL(x, www), { recursive: true });
