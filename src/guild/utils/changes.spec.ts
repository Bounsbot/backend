import { GuildConfigurationSchema } from '../schemas/guildConfiguration.schema';
import { flatten, idsIn } from './changes';

test('seuls les sous-réglages connus et envoyés sont écrits', () => {
  expect(flatten(GuildConfigurationSchema, {
    logs: { message: '1', inconnu: 2, excludeVocalChannels: ['3'] }, welcome: { guild: { active: true } }, reactionChannel: { '1': ['🎉'] },
    tickets: { message: { a: 1 } }, birthday: null, sheesh: true, $where: 'x', constructor: 'x',
  })).toEqual({
    'logs.message': '1', 'logs.excludeVocalChannels': ['3'], 'welcome.guild.active': true, reactionChannel: { '1': ['🎉'] },
    'tickets.message': { a: 1 }, sheesh: true,
  });
});

test('identifiants trouvés dans toutes les formes de réglages', () => {
  const [a, b, c] = ['1', '2', '3'].map(n => n.repeat(18));
  expect(idsIn([{ roles: [a, a] }, [{ level: 5, role: { id: b } }], { '10': c, '100': null }, undefined])).toEqual([a, b, c]);
  expect(idsIn(undefined)).toEqual([]);
});
