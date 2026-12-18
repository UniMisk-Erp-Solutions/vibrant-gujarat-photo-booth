import { useEffect, useState } from 'react';
import { SCENE_DURATION_MS, SCENES } from '../data/scenes.js';
import Viewfinder from './Viewfinder.jsx';
import './HeroSlideshow.css';

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Cross-fading photographs. Only opacity and transform animate, so the GPU does
// the work on the tablet.
export function useSceneRotation() {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (prefersReducedMotion()) return undefined;
    const timer = setInterval(() => setIndex((i) => (i + 1) % SCENES.length), SCENE_DURATION_MS);
    return () => clearInterval(timer);
  }, []);

  return index;
}

export default function HeroSlideshow({ activeIndex }) {
  return (
    <div className="hero" aria-hidden="true">
      {SCENES.map((scene, i) => (
        <img
          key={scene.id}
          className={`hero__slide${i === activeIndex ? ' is-active' : ''}`}
          src={scene.image}
          style={{ objectPosition: scene.focus }}
          alt=""
          decoding="async"
        />
      ))}
      <div className="hero__shade" />
      <Viewfinder className="hero__frame" />
    </div>
  );
}
