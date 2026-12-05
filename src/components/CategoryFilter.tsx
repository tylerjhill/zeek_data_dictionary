import React from 'react';
import { categories, zeekLogs } from '../data/zeekLogs';

interface CategoryFilterProps {
  selectedCategories: Set<string>;
  onCategoryToggle: (categoryId: string) => void;
}

export const CategoryFilter: React.FC<CategoryFilterProps> = ({
  selectedCategories,
  onCategoryToggle,
}) => {
  return (
    <div>
      <div className="nx-kicker mb-2">Categories</div>
      <div className="flex flex-wrap gap-1.5">
        {categories.map(category => {
          const on = selectedCategories.has(category.id);
          const count = zeekLogs.filter(log => log.category === category.id).length;
          return (
            <button
              key={category.id}
              type="button"
              className={`nx-chip ${on ? 'is-on' : ''}`}
              onClick={() => onCategoryToggle(category.id)}
              aria-pressed={on}
              title={category.description}
            >
              <i style={{ background: category.color, opacity: on ? 1 : 0.45 }} />
              {category.name}
              <span className="nx-muted">{count}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
