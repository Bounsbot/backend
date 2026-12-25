import { Schema } from 'mongoose';

/**
 * Change seulement les sous-réglages envoyés et connus : `{ logs: { message: "1" } }` devient `{ "logs.message": "1" }`.
 * Écrire l'objet entier effacerait ceux que le bot connaît et pas l'API.
 */
export const flatten = (schema: Schema, changes: Record<string, any>, prefix = ''): Record<string, any> =>
    Object.assign({}, ...Object.entries(changes).map(([key, value]) => {
        const type: any = Object.prototype.hasOwnProperty.call(schema.paths, key) ? schema.paths[key] : null;
        if (!type) return {};
        if (type.instance === 'Embedded') return value && typeof value == 'object' ? flatten(type.schema, value, `${prefix}${key}.`) : {};
        return { [prefix + key]: value };
    }));

/** Identifiants Discord contenus dans une valeur, quelle que soit sa forme */
export const idsIn = (value: any): string[] => [...new Set(JSON.stringify(value ?? null).match(/\b\d{17,20}\b/g) ?? [])];
