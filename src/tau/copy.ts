/** Count + noun with correct plural: plural(1, "file") → "1 file", plural(2, "file") → "2 files". */
export const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;
