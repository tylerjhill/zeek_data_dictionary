import React, { useState } from 'react';
import { Search, X } from 'lucide-react';

interface SearchBarProps {
  onSearch: (query: string) => void;
  inputRef?: React.RefObject<HTMLInputElement>;
  placeholder?: string;
}

export const SearchBar: React.FC<SearchBarProps> = ({
  onSearch,
  inputRef,
  placeholder = 'Search logs and fields',
}) => {
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);

  const update = (value: string) => {
    setQuery(value);
    onSearch(value);
  };

  return (
    <div className="relative">
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 nx-muted" />
      <input
        ref={inputRef}
        value={query}
        onChange={event => update(event.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder={placeholder}
        className="nx-input"
        aria-label="Search logs and fields"
      />
      {query ? (
        <button
          type="button"
          className="absolute right-2 top-1/2 -translate-y-1/2 nx-icon-btn"
          style={{ width: 28, height: 28 }}
          onClick={() => update('')}
          aria-label="Clear search"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      ) : !focused ? (
        <kbd className="nx-kbd absolute right-3 top-1/2 -translate-y-1/2">/</kbd>
      ) : null}
    </div>
  );
};
