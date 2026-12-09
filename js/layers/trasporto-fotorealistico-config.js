// Vista fotorealistica dei mezzi: Google Photorealistic 3D Tiles tramite Cesium ion (piano gratuito, solo uso non commerciale).

// Token Cesium ion DEDICATO a questo sito: solo «assets:read» sull'asset 2275207 e URL consentiti https://palermohub.opendatasicilia.it/,
// https://palermohub.github.io/ (e http://localhost:* per lo sviluppo). Sta in chiaro nella pagina: la restrizione di URL è la sua difesa.
// Vuoto = la vista non è disponibile e il pulsante resta nascosto. Non riusare il token di altri progetti.
export const TOKEN_ION = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJub25jZSI6IjM3WDVFOHFWSGZwZU1mVGEiLCJqdGkiOiIyZjk3ZDIxMC0wMjExLTQ0ZjYtODJmYy03MDRjZWE0OTJhZDciLCJpZCI6MTc2ODkzLCJzdWIiOiJnYnZpdHJhbm8iLCJpc3MiOiJodHRwczovL2FwaS5jZXNpdW0uY29tIiwiYXVkIjoiZGlnaXRhbHR3aW4iLCJpYXQiOjE3OTY4NTIwNjh9.iBlihFE6NImMWDxo2Z_4k4TKorqEz7EJgdyevA7VkiE';

export const ASSET_GOOGLE = 2275207; // «Google Photorealistic 3D Tiles» su Cesium ion

// Differenza (m) tra l'altezza sull'ellissoide WGS84 (mesh Google) e sul livello del mare (DTM): si somma alla quota dei mezzi.
// PROVVISORIO: l'ondulazione del geoide a Palermo è dell'ordine di +45…48 m; va misurata su un punto piano noto confrontando mesh e DTM.
export const OFFSET_GEOIDE_M = 47;
