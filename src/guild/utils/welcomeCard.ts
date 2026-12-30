/**
 * Visuel de bienvenue créé sur le site. Le bot le dessine à chaque arrivée : tout est borné ici.
 * Les champs sont ceux que lit `custom` dans src/utils/welcomeCards.mjs (bot et site)
 */
type Check = (value: any) => boolean;

const between = (min: number, max: number): Check => (value) => Number.isFinite(value) && value >= min && value <= max;
const among = (...list: any[]): Check => (value) => list.includes(value);
const color: Check = (value) => typeof value == 'string' && /^#[\da-f]{6}$/i.test(value);
const yes: Check = (value) => typeof value == 'boolean';
/** Téléchargée par le bot : jamais une autre adresse, qui pourrait être interne */
const image: Check = (value) => typeof value == 'string' && /^https:\/\/i\.imgur\.com\/\w+\.(png|jpe?g|gif|webp)$/i.test(value);

const PLACE = { x: between(-2400, 2400), y: between(-2400, 2400), w: between(1, 2400), h: between(1, 2400), angle: between(-360, 360), opacity: between(0, 1), shadow: yes };
const BOX = { ...PLACE, form: among('rect', 'round', 'circle', 'hexagon'), color, color2: color, border: between(0, 60), borderColor: color };
const LAYERS: Record<string, Record<string, Check>> = {
    avatar: BOX,
    shape: BOX,
    image: { ...BOX, image },
    text: { ...PLACE, text: (value) => typeof value == 'string' && value.length <= 300 && value.split('\n').length <= 5, size: between(8, 300), weight: among(300, 400, 600, 800), align: among('left', 'center', 'right'), color },
};
const NEEDED = { avatar: ['form'], shape: ['form'], image: ['form'], text: ['text', 'size', 'weight', 'align'] };
const MAX_LAYERS = 30, MAX_IMAGES = 6;

const isObject = (value: any) => value && typeof value == 'object' && !Array.isArray(value);
/** Aucun champ inconnu. Vide (null) : comme s'il manquait */
const matches = (value: Record<string, any>, spec: Record<string, Check>) => Object.entries(value).every(([key, item]) => Object.prototype.hasOwnProperty.call(spec, key) && (item == null || spec[key](item)));

export const isWelcomeCard: Check = (card) => {
    if (card === null) return true;
    if (!isObject(card)) return false;
    const { layers, ...background } = card;
    return matches(background, { color, color2: color, image, blur: between(0, 40), veil: between(0, 0.9) })
        && Array.isArray(layers) && layers.length <= MAX_LAYERS && layers.filter(layer => layer?.type == 'image').length <= MAX_IMAGES
        && layers.every(layer => {
            if (!isObject(layer) || !Object.prototype.hasOwnProperty.call(LAYERS, layer.type)) return false;
            const { type, ...fields } = layer;
            return ['x', 'y', 'w', 'h', ...NEEDED[type]].every(key => fields[key] != null) && matches(fields, LAYERS[type]);
        });
};
