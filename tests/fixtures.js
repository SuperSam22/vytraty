// Усі дані вигадані.
const HEAD = 'date,account,category,amount,currency,converted amount,currency,description';
export const monefyCsv = (...rows) => `\uFEFF${[HEAD, ...rows].join('\r\n')}\r\n`;

export const COFFEE = '05.12.2026,Cash,Eating out,-85,UAH,-85,UAH,Кава';
export const ROWS = [
  '03.12.2026,Cash,Food,-350.5,UAH,-350.5,UAH,"Хліб, сир і ""домашнє"" молоко"',
  COFFEE,
  COFFEE,
  '06.12.2026,Cash,Salary,25000,UAH,25000,UAH,Виплата',
  '07.12.2026,Card,Hobby,-12,EUR,-582,UAH,',
  '08.12.2026,Cash,Entertainment,-400,UAH,-400,UAH,Поповнив Ф’ючі',
];
