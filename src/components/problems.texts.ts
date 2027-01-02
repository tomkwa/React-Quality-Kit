import { inLanguages } from '@/domain/language'

export const texts = inLanguages({
  pl: {
    notANumber: 'Wpisz liczbę, na przykład 12,5.',
    twoMeanings: 'Nie wiadomo, czy to tysiące, czy ułamek. Tysiące wpisz bez kropki i przecinka: 1500. Ułamek zakończ zerem: 1,2340.',
    thousandsOrTooPrecise: 'Za dużo cyfr po przecinku. Jeśli to tysiące, wpisz je bez kropki i przecinka: 1500.',
    notWhole: 'Wpisz liczbę całkowitą.',
    tooPrecise: 'Za dużo cyfr po przecinku.',
    tooBig: 'Ta liczba jest za duża.',
    notADay: 'Wpisz dzień, miesiąc i rok, na przykład 31.01.2027.',
  },
  en: {
    notANumber: 'Enter a number, for example 12.5.',
    twoMeanings: 'This could be thousands or a fraction. Write thousands without a dot or a comma: 1500. End a fraction with a zero: 1.2340.',
    thousandsOrTooPrecise: 'Too many digits after the decimal point. If these are thousands, write them without a dot or a comma: 1500.',
    notWhole: 'Enter a whole number.',
    tooPrecise: 'Too many digits after the decimal point.',
    tooBig: 'This number is too big.',
    notADay: 'Enter the day, the month and the year, for example 31/01/2027.',
  },
})
