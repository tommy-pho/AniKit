import { BLOCK_CATEGORIES, type BlockCategory } from '../types/block'
import { CATEGORY_METADATA } from '../types/categories'
import Button from './Button'
import './CategoryFilter.css'

export type CategoryFilterValue = BlockCategory | 'all'

interface CategoryFilterProps {
  activeCategory: CategoryFilterValue
  onSelect: (category: CategoryFilterValue) => void
}

const CATEGORY_KEYS = [...BLOCK_CATEGORIES]

function CategoryFilter({ activeCategory, onSelect }: CategoryFilterProps): React.JSX.Element {
  const allActive = activeCategory === 'all'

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

      {CATEGORY_KEYS.map((category) => {
        const isActive = activeCategory === category

        return (
          <Button
            key={category}
            variant={isActive ? 'primary' : 'ghost'}
            size="sm"
            className="category-filter__chip"
            aria-pressed={isActive}
            onClick={() => onSelect(category)}
          >
            {CATEGORY_METADATA[category].label}
          </Button>
        )
      })}
    </div>
  )
}

export default CategoryFilter
