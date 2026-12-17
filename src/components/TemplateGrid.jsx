import { useLayoutEffect, useRef } from 'react';
import TemplateCard from './TemplateCard.jsx';
import './TemplateGrid.css';

// The templates, two across, scrolled up and down. Tapping a card selects it.
// `header` is the first row and scrolls with the cards. The list opens at the chosen card.
export default function TemplateGrid({ header, templates, selectedId, onSelect }) {
  const gridRef = useRef(null);

  // Coming back from the preview, the chosen card is in view
  useLayoutEffect(() => {
    const grid = gridRef.current;
    const card = grid.querySelector('[data-selected="true"]');
    grid.scrollTop = card ? card.offsetTop - (grid.clientHeight - card.offsetHeight) / 2 : 0;
  }, []);

  return (
    <ul className="template-grid" ref={gridRef}>
      <li className="template-grid__header">{header}</li>
      {templates.map((template, position) => (
        <li
          className="template-grid__item"
          key={template.id}
          data-selected={template.id === selectedId}
          style={{ '--order': Math.min(position, 8) }}
        >
          <TemplateCard
            template={template}
            selected={template.id === selectedId}
            onSelect={() => onSelect(template.id)}
          />
        </li>
      ))}
    </ul>
  );
}
