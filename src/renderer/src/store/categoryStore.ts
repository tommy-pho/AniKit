import type { Category } from '../types/category'
import { DEFAULT_CATEGORY_ACCENT } from '../types/categories'
import * as blockStore from './blockStore'

const OTHER_CATEGORY_KEY = 'other'
const RESERVED_CATEGORY_KEYS = new Set(['all'])

async function readCategories(): Promise<Category[]> {
  return window.api.readCategories()
}

async function writeCategories(categories: Category[]): Promise<void> {
  await window.api.writeCategories(categories)
}

function slugify(label: string): string {
  return label
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function createUniqueKey(label: string, categories: Category[]): string {
  const base = slugify(label) || 'category'
  const usedKeys = new Set(categories.map((category) => category.key))
  let key = base
  let suffix = 2

  while (RESERVED_CATEGORY_KEYS.has(key) || usedKeys.has(key)) {
    key = `${base}-${suffix}`
    suffix += 1
  }

  return key
}

function requireLabel(label: string): string {
  const trimmed = label.trim()

  if (!trimmed) throw new Error('Category label is required.')

  return trimmed
}

export async function list(): Promise<Category[]> {
  return readCategories()
}

export async function get(key: string): Promise<Category | undefined> {
  return (await readCategories()).find((category) => category.key === key)
}

export async function add(input: {
  label: string
  description?: string
  accent?: string
}): Promise<Category> {
  const categories = await readCategories()
  const label = requireLabel(input.label)
  const category: Category = {
    id: crypto.randomUUID(),
    key: createUniqueKey(label, categories),
    label,
    description: input.description ?? '',
    accent: input.accent ?? DEFAULT_CATEGORY_ACCENT
  }

  categories.push(category)
  await writeCategories(categories)

  return category
}

export async function rename(key: string, label: string): Promise<Category | undefined> {
  const categories = await readCategories()
  const index = categories.findIndex((category) => category.key === key)

  if (index === -1) return undefined

  const updated: Category = { ...categories[index], label: requireLabel(label) }
  categories[index] = updated
  await writeCategories(categories)

  return updated
}

export async function remove(key: string): Promise<boolean> {
  if (key === OTHER_CATEGORY_KEY) return false

  const categories = await readCategories()

  if (!categories.some((category) => category.key === key)) return false

  const blocks = await blockStore.list()

  for (const block of blocks) {
    if (block.category === key) {
      await blockStore.update(block.id, { category: OTHER_CATEGORY_KEY })
    }
  }

  await writeCategories(categories.filter((category) => category.key !== key))
  return true
}

export async function updateAccent(key: string, accent: string): Promise<Category | undefined> {
  const categories = await readCategories()
  const index = categories.findIndex((category) => category.key === key)

  if (index === -1) return undefined

  const updated: Category = { ...categories[index], accent }
  categories[index] = updated
  await writeCategories(categories)

  return updated
}
