// Il DTM dell'app in tile Terrarium: la quota di un pixel (la usa il trasporto, per seguire il terreno).

// quota dal colore Terrarium
export const quotaTerrarium = (r, g, b) => r * 256 + g + b / 256 - 32768;
