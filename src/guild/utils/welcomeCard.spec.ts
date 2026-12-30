import { model } from 'mongoose';
import { GuildConfigurationSchema } from '../schemas/guildConfiguration.schema';
import { flatten } from './changes';
import { isWelcomeCard } from './welcomeCard';

const box = { x: 0, y: 0, w: 100, h: 100 };
const text = { ...box, type: 'text', text: '{user}', size: 40, weight: 800, align: 'left', color: '#ffffff' };
const card = (...layers: any[]) => ({ color: '#112233', color2: null, layers });

test('visuel de bienvenue accepté', () => {
    expect(isWelcomeCard(null)).toBe(true);
    expect(isWelcomeCard({ ...card(text, { ...box, type: 'avatar', form: 'circle', border: 8, borderColor: '#ffffff' }, { ...box, type: 'image', form: 'rect', image: 'https://i.imgur.com/0QIj93P.png' }), image: 'https://i.imgur.com/0QIj93P.png', blur: 8, veil: 0.4 })).toBe(true);
});

test.each([
    ['liste', []], ['sans éléments', { color: '#112233' }], ['couleur', { ...card(), color: 'red' }], ['type inconnu', card({ ...box, type: 'constructor' })],
    ['adresse interne', card({ ...box, type: 'image', form: 'rect', image: 'http://127.0.0.1/a.png' })], ['fond ailleurs', { ...card(), image: 'https://exemple.com/a.png' }],
    ['champ en trop', card({ ...text, onclick: 'x' })], ['taille énorme', card({ ...text, size: 1e9 })], ['pas un nombre', card({ ...text, x: '1' })],
    ['texte trop long', card({ ...text, text: 'a'.repeat(301) })], ['trop de lignes', card({ ...text, text: '\n'.repeat(9) })], ['trop d’éléments', card(...Array(31).fill(text))], ['élément vide', card(null)],
])('visuel refusé : %s', (_, value) => expect(isWelcomeCard(value)).toBe(false));

test('visuel enregistré en entier, et vérifié par le schéma', () => {
    const Configuration = model('CardTest', GuildConfigurationSchema), save = (custom: any) => ({ guild: '1', welcome: { guild: { custom } } });
    expect(flatten(GuildConfigurationSchema, save(card(text)))).toMatchObject({ 'welcome.guild.custom': card(text) });
    expect(new Configuration(save(card(text))).validateSync()).toBeUndefined();
    expect(Object.keys(new Configuration(save({ ...card(), image: 'http://127.0.0.1/a.png' })).validateSync().errors)).toContain('welcome.guild.custom');
});
