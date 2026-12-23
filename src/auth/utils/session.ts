import { createHash } from 'crypto';
import { setTimeout as wait } from 'timers/promises';
import type { Cache } from 'cache-manager';

/** Durée d'une session, en secondes */
export const SESSION_SECONDS = 600000;

const key = (token: string) => `LOGGED_OUT_${createHash('sha256').update(token).digest('hex')}`;

/** Une session signée reste valable jusqu'à son expiration : la déconnexion la note ici jusque-là */
export const logOut = (token: string, cache: Cache) => cache.set(key(token), true, SESSION_SECONDS * 1000);

/** Redis en panne ou muet : ne déconnecter ni bloquer personne */
export const isLoggedOut = async (token: string, cache: Cache) =>
    !!await Promise.race([cache.get(key(token)).catch(() => null), wait(1000, null, { ref: false })]);
