import { ArrowRight } from 'lucide-react';
import Button from '../components/Button.jsx';
import HeroSlideshow, { useSceneRotation } from '../components/HeroSlideshow.jsx';
import { SCENES } from '../data/scenes.js';
import { useTranslation } from '../localization/LanguageContext.js';
import { enterKioskMode } from '../services/fullscreenService.js';
import './WelcomePage.css';

export default function WelcomePage({ onStart }) {
  const { language, t } = useTranslation();
  const sceneIndex = useSceneRotation();
  const scene = SCENES[sceneIndex];

  const handleStart = () => {
    enterKioskMode();
    onStart();
  };

  return (
    <section className="welcome">
      <HeroSlideshow activeIndex={sceneIndex} />

      <div className="welcome__caption">
        <p className="welcome__place" key={`${scene.id}-${language}`}>
          {t(`scenes.${scene.id}`)}
        </p>
        <div className="welcome__progress" aria-hidden="true">
          {SCENES.map(({ id }, i) => (
            <span key={id} className={i === sceneIndex ? 'is-active' : ''} />
          ))}
        </div>
        <p className="welcome__credit">
          {t('common.photo')}: {scene.author} · {scene.license}
        </p>
      </div>

      {/* The key replays the entrance when the language changes */}
      <div className="welcome__copy" key={language}>
        <h1 className="welcome__title">
          <span>{t('welcome.titleLine1')}</span>
          <em>{t('welcome.titleLine2')}</em>
        </h1>
        <p className="welcome__tagline">{t('welcome.tagline')}</p>
      </div>

      <div className="welcome__action">
        <Button wide trailingIcon={ArrowRight} onClick={handleStart}>
          {t('welcome.start')}
        </Button>
      </div>
    </section>
  );
}
