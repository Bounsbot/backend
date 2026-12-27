const server = { type: 'string', description: "Identifiant du serveur. Inutile si un seul serveur est ouvert à l'IA." };
const tool = (name: string, title: string, description: string, properties: Record<string, any> = {}, required: string[] = [], annotations: object = { readOnlyHint: true }) => ({
    name, title, description, inputSchema: { type: 'object', properties, required, additionalProperties: false }, annotations: { title, openWorldHint: false, ...annotations },
});

/** `prepare_*` ne change rien : seul `apply_plan` agit, sur un plan déjà montré */
export const TOOLS = [
    tool('list_servers', 'Mes serveurs', "Serveurs Discord que la personne a ouverts à l'IA, et jusqu'à quand."),
    tool('get_guide', 'Mode d’emploi', "À lire avant de préparer quoi que ce soit : actions possibles, format des messages, boutons et rôles à prendre, variables, réglages et fonctions du bot.", {
        topic: { type: 'string', enum: ['actions', 'messages', 'buttons', 'variables', 'settings', 'features'] },
    }, ['topic']),
    tool('read_server', 'Lire le serveur', 'Salons, rôles, accès et problèmes de réglage. Avec `channel` : le détail des droits de ce salon.', { server, channel: { type: 'string', description: 'Identifiant du salon' } }),
    tool('find_members', 'Chercher un membre', 'Trouve des membres par pseudo ou identifiant, avec leurs rôles.', { server, query: { type: 'string' } }, ['query']),
    tool('read_bot_messages', 'Messages du bot', 'Derniers messages envoyés par le bot dans un salon, pour les modifier ou les supprimer. Ceux des membres ne sont pas lisibles.', { server, channel: { type: 'string' } }, ['channel']),
    tool('read_bot_settings', 'Réglages du bot', "État actuel d'une partie du bot. `config` : les réglages ; `buttons` : ce que les boutons peuvent faire ici ; les autres : ce que gère prepare_feature.", { server, part: { type: 'string', enum: ['config', 'buttons', 'automod', 'commands', 'voice', 'activities', 'templates'] } }, ['part']),
    tool('prepare_changes', 'Préparer des changements', "Salons, rôles, droits, messages, rôles des membres, apparence du serveur. Rend la liste exacte de ce qui changera et un plan à appliquer. Ne change rien. Voir get_guide « actions », « messages » et « buttons ».", {
        server, name: { type: 'string', maxLength: 50, description: 'Nom court du changement, vu par la personne' },
        actions: { type: 'array', minItems: 1, maxItems: 100, items: { type: 'object', properties: { type: { type: 'string' }, id: { type: 'string', description: 'Nom libre, à viser ensuite avec « new:<id> »' } }, required: ['type'] } },
    }, ['name', 'actions']),
    tool('prepare_settings', 'Préparer des réglages', 'Réglages du bot (bienvenue, niveaux, logs, tickets…). Rend la valeur actuelle et la nouvelle, et un plan à appliquer. Ne change rien. Voir get_guide « settings ».', { server, settings: { type: 'object', description: 'Seulement ce qui change, par exemple {"welcome":{"guild":{"active":true}}}' } }, ['settings']),
    tool('prepare_feature', 'Préparer une fonction', "Active ou règle une fonction du bot qui agit sur Discord (AutoMod, vérification, vocaux temporaires, commandes, compteurs…). Rend un plan à appliquer. Ne change rien. Voir get_guide « features ».", { server, feature: { type: 'string' }, options: { type: 'object' } }, ['feature']),
    tool('test_message', 'Essayer un message', "Envoie le message en privé à la personne, pour qu'elle voie le vrai rendu avant de le publier. Voir get_guide « messages ».", { server, message: { type: 'object' } }, ['message'], { readOnlyHint: false, destructiveHint: false }),
    tool('apply_plan', 'Appliquer', "Applique un plan préparé, exactement comme il a été montré. À appeler seulement après l'accord de la personne. Un plan sert une fois et expire après 30 minutes.", {
        server, plan: { type: 'string' }, confirm_deletions: { type: 'boolean', description: 'Obligatoire si le plan supprime quelque chose : la personne a dit oui à ces suppressions précises' },
    }, ['plan'], { readOnlyHint: false, destructiveHint: true }),
    tool('get_changes', "Suivre l'avancement", "Où en est un changement, ce qu'il a créé et ce qui a raté. Sans `change` : les derniers.", { server, change: { type: 'string' } }),
    tool('undo_change', 'Annuler', "Remet comme avant ce qu'un changement a fait et retire ce qu'il a créé. Refusé si le changement a créé des salons : la personne l'annule elle-même avec le bouton de /stats, « Accès de l'IA ». Ne recrée pas un rôle supprimé : pour ça, la personne ouvre avec /backup la sauvegarde reçue en message privé. Demander l'accord de la personne.", { server, change: { type: 'string' } }, ['change'], { readOnlyHint: false, destructiveHint: true }),
];
