declare module "sql.js/dist/sql-wasm-inline.js" { const init: () => Promise<import("sql.js").SqlJsStatic>; export default init; }
declare module "sql.js/dist/sql-asm.js" { const init: () => Promise<import("sql.js").SqlJsStatic>; export default init; }
declare module "pdfkit-browser" { const P: new (o: object) => any; export default P; }
