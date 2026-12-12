import { useEffect, useLayoutEffect, useRef } from 'react';
import TemplateCard from './TemplateCard.jsx';
import './TemplateCarousel.css';

// Native scroll-snap gives smooth touch swiping. Whichever card rests in the
// middle is the selected one.
export default function TemplateCarousel({ templates, selectedIndex, onSelect }) {
  const trackRef = useRef(null);
  const selectedRef = useRef(selectedIndex);
  // Set while a tap or arrow press scrolls, so cards passed on the way are ignored
  const targetRef = useRef(null);
  // Index last reported by the track itself, which needs no scrolling
  const swipedRef = useRef(null);
  selectedRef.current = selectedIndex;

  const centreOf = (index) => {
    const track = trackRef.current;
    const card = track.children[index];
    return card.offsetLeft - (track.clientWidth - card.clientWidth) / 2;
  };

  const nearestIndex = () => {
    const { scrollLeft } = trackRef.current;
    let best = 0;
    for (let i = 1; i < templates.length; i += 1) {
      if (Math.abs(centreOf(i) - scrollLeft) < Math.abs(centreOf(best) - scrollLeft)) best = i;
    }
    return best;
  };

  const scrollToIndex = (index, behavior) =>
    trackRef.current.scrollTo({ left: centreOf(index), behavior });

  // Position before first paint, and again if the screen size changes
  useLayoutEffect(() => {
    scrollToIndex(selectedRef.current, 'instant');
    const observer = new ResizeObserver(() => scrollToIndex(selectedRef.current, 'instant'));
    observer.observe(trackRef.current);
    return () => observer.disconnect();
  }, []);

  // Follow selections made outside the track (arrow buttons and card taps).
  // Selections that came from a swipe are left alone, so a fling is never cut short.
  useEffect(() => {
    const fromSwipe = swipedRef.current === selectedIndex;
    swipedRef.current = null;
    if (fromSwipe) return;
    if (targetRef.current === null && nearestIndex() === selectedIndex) return;
    targetRef.current = selectedIndex;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    scrollToIndex(selectedIndex, reduced ? 'instant' : 'smooth');
  }, [selectedIndex]);

  const handleScroll = () => {
    const nearest = nearestIndex();
    if (targetRef.current !== null) {
      if (nearest === targetRef.current) targetRef.current = null;
      return;
    }
    if (nearest !== selectedRef.current) {
      swipedRef.current = nearest;
      onSelect(nearest);
    }
  };

  // A finger or wheel takes over from any scroll in progress
  const releaseTarget = () => {
    targetRef.current = null;
  };

  return (
    <ul
      className="carousel"
      ref={trackRef}
      onScroll={handleScroll}
      onPointerDown={releaseTarget}
      onWheel={releaseTarget}
    >
      {templates.map((template, index) => (
        <li className="carousel__item" key={template.id}>
          <TemplateCard
            template={template}
            number={index + 1}
            selected={index === selectedIndex}
            onSelect={() => onSelect(index)}
          />
        </li>
      ))}
    </ul>
  );
}
