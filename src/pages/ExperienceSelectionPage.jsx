import { Check } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { EXPERIENCES } from '../data/experiences.js';
import { useTranslation } from '../localization/LanguageContext.js';
import './ExperienceSelectionPage.css';

// Long enough to see the card light up before the gallery opens
const SHOW_CHOICE_MS = 350;

export default function ExperienceSelectionPage({ selected, onSelect, onContinue }) {
  const { t } = useTranslation();
  const timer = useRef(null);

  // Leaving the screen early must not open the gallery afterwards
  useEffect(() => () => clearTimeout(timer.current), []);

  const choose = (id) => {
    // A second tap while the first is on its way changes nothing
    if (timer.current) return;
    onSelect(id);
    timer.current = setTimeout(onContinue, SHOW_CHOICE_MS);
  };

  return (
    <section className="screen experience">
      <div className="experience__heading">
        <h1>{t('experience.title')}</h1>
        <p>{t('experience.subtitle')}</p>
      </div>

      <ul className="experience__list">
        {EXPERIENCES.map(({ id, image, focus, credit }, index) => (
          <li className="experience__item" key={id} style={{ '--order': index }}>
            <button
              type="button"
              className="experience__card"
              aria-pressed={selected === id}
              onClick={() => choose(id)}
            >
              <img
                className="experience__image"
                src={image}
                style={{ objectPosition: focus }}
                alt=""
                decoding="async"
              />
              <span className="experience__shade" />
              {selected === id && (
                <span className="experience__chosen">
                  <Check aria-hidden="true" />
                  {t('selection.selected')}
                </span>
              )}
              <span className="experience__text">
                <span className="experience__name">{t(`experience.${id}.name`)}</span>
                <span className="experience__description">{t(`experience.${id}.description`)}</span>
                <span className="experience__source">
                  {`${t('common.photo')}: ${credit.author} · ${credit.license}`}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
