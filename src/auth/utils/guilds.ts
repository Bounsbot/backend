import type { Cache } from 'cache-manager';
import { invalidTokenException } from '../auth.exception';

const ADMINISTRATOR = 8n;

export interface DiscordGuild { id: string; name: string; icon: string | null; owner: boolean; permissions: string; bot?: boolean }

/** Serveurs où la personne est admin, d'après Discord lui-même. Une minute en cache : Discord limite cet appel */
export const adminGuilds = async (token: string, userId: string, cache: Cache): Promise<DiscordGuild[]> => {
    const key = `ADMIN_GUILDS_${userId}`;
    const known = await cache.get<DiscordGuild[]>(key);
    if (known) return known;

    const response = await fetch('https://discord.com/api/v10/users/@me/guilds', { headers: { authorization: token } });
    if (response.status == 401) throw new invalidTokenException();
    if (!response.ok) throw new Error(`Discord guilds: ${response.status}`);

    const guilds: DiscordGuild[] = (await response.json()).filter(guild => guild.owner || (BigInt(guild.permissions) & ADMINISTRATOR));
    await cache.set(key, guilds, 60 * 1000);
    return guilds;
}
