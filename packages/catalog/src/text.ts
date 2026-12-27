const LETTERS: Readonly<Record<string, string>> = {
  ß: 'ss',
  æ: 'ae',
  œ: 'oe',
  ø: 'o',
  đ: 'd',
  ð: 'd',
  ł: 'l',
  þ: 'th',
  ı: 'i',
};

/** Lower case words without accents or punctuation: "P!nk & Beyoncé" becomes "pink and beyonce". */
export const toWords = (text: string): string =>
  text
    .replace(/['’‘ʼ`´.]/g, '')
    .replace(/(\p{L})!(?=\p{L})/gu, '$1i')
    .replace(/\$(?=\p{L})/gu, 's')
    .replace(/&/g, ' and ')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[ßæœøđðłþı]/g, (letter) => LETTERS[letter] ?? letter)
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** Makes "AC/DC", "ac dc" and "ACDC" equal. */
export const withoutSpaces = (words: string): string => words.replace(/ /g, '');
