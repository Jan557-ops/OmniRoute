declare module 'virtual:fragenkatalog' {
  const catalog: import('./importer/excel').Catalog | null;
  export default catalog;
}
