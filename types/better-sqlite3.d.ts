declare module "better-sqlite3" {
  interface Statement {
    run(...params: unknown[]): { changes: number; lastInsertRowid: number | bigint };
    get(...params: unknown[]): unknown;
    all(...params: unknown[]): unknown[];
  }
  interface Transaction<F extends (...args: never[]) => unknown> {
    (...args: Parameters<F>): ReturnType<F>;
  }
  interface DatabaseInstance {
    exec(source: string): this;
    prepare(source: string): Statement;
    transaction<F extends (...args: never[]) => unknown>(fn: F): Transaction<F>;
    close(): this;
  }
  interface DatabaseConstructor {
    new (filename?: string, options?: { readonly?: boolean; fileMustExist?: boolean; timeout?: number }): DatabaseInstance;
    (filename?: string, options?: { readonly?: boolean; fileMustExist?: boolean; timeout?: number }): DatabaseInstance;
  }
  const Database: DatabaseConstructor;
  export default Database;
}
