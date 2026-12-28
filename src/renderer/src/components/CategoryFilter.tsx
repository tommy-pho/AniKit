import { useEffect, useState } from 'react'
import { list as listCategories } from '../store/categoryStore'
import type { Category } from '../types/category'
import Button from './Button'
import './CategoryFilter.css'

export type CategoryFilterValue = string

interface CategoryFilterProps {
  activeCategory: CategoryFilterValue
  onSelect: (category: CategoryFilterValue) => void
}

function CategoryFilter({ activeCategory, onSelect }: CategoryFilterProps): React.JSX.Element {
  const [categories, setCategories] = useState<Category[]>([])
  const allActive = activeCategory === 'all'

  useEffect(() => {
    let cancelled = false

    const loadCategories = async (): Promise<void> => {
      try {
        const nextCategories = await listCategories()
        if (!cancelled) setCategories(nextCategories)
      } catch (error) {
        console.error('[categoryStore] Could not load categories.', error)
      }
    }

    void loadCategories()

    return () => {
      cancelled = true
    }
  }, [])

  return (
    <div className="category-filter" role="group" aria-label="Filter blocks by category">
      <Button
        variant={allActive ? 'primary' : 'ghost'}
        size="sm"
        className="category-filter__chip"
        aria-pressed={allActive}
        onClick={() => onSelect('all')}
      >
        All
      </Button>

      {categories.map((category) => {
        const isActive = activeCategory === category.key

        return (
          <Button
            key={category.id}
            variant={isActive ? 'primary' : 'ghost'}
            size="sm"
            className="category-filter__chip"
            aria-pressed={isActive}
            onClick={() => onSelect(category.key)}
          >
            {category.label}
          </Button>
        )
      })}
    </div>
  )
}

export default CategoryFilter
