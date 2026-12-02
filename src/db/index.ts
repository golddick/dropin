import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

let instance: ReturnType<typeof create> | undefined;
function create() {
  return drizzle(postgres(process.env.DATABASE_URL!, { max: 5 }), { schema });
}
export const db = () => (instance ??= create());
