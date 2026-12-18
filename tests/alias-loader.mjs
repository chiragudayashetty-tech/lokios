import { pathToFileURL } from 'node:url'
import { readFile } from 'node:fs/promises'
import path from 'node:path'

export async function resolve(specifier, context, nextResolve) {
  if (specifier === '@/lib/supabase/client') return { url: 'mock:supabase', shortCircuit: true }
  if (specifier.startsWith('@/')) return { url: pathToFileURL(path.resolve('src', specifier.slice(2)) + '.js').href, shortCircuit: true }
  return nextResolve(specifier, context)
}
export async function load(url, context, nextLoad) {
  if (url === 'mock:supabase') return { format: 'module', source: 'export const createClient = () => globalThis.testClient', shortCircuit: true }
  if (url.startsWith('file:') && url.includes('/src/') && url.endsWith('.js')) return { format: 'module', source: await readFile(new URL(url), 'utf8'), shortCircuit: true }
  return nextLoad(url, context)
}
