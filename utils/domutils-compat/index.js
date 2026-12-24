// Remove this adapter when cheerio-select ships support for domutils 4.
// Both cheerio-select 2.1 and css-select 5 expect the old isTag re-export.
export * from 'domutils-v4';
export { isTag } from 'domhandler';
